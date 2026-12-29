import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FindOptionsWhere,
  ILike,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThan,
} from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { NotificationService } from '~/modules/notifications/services/notification.service';
import { OrgUserService } from '~/modules/users/services/org-user.service';
import { inAudience, type Audience } from '../audience';
import { NoticeStatus, noticeStatus } from '../enums/notice.enum';
import type {
  ManagedNoticeDto,
  NoticeAttachmentDto,
  NoticeAttachmentLinkDto,
  NoticeAudienceOptionsDto,
  NoticeFeedItemDto,
  NoticePersonDto,
  NoticeReachDto,
  NoticeReadsDto,
} from '../dto/notice-view.dto';
import {
  AudienceDto,
  CreateNoticeDto,
  FilterNoticeDto,
  UpdateNoticeDto,
} from '../dto/notice.dto';
import type { Notice } from '../entities/notice.entity';
import {
  NoticeReadRepository,
  NoticeRepository,
} from '../repositories/notice.repositories';
import { AudienceService } from './audience.service';
import { StoredFileDto } from '~/common/dto/stored-file.dto';

const NEEDS_IDS = new Set(['role', 'class', 'section', 'group', 'users']);

/** What the caller may do with notices. */
export interface NoticeScope {
  /** Sees everyone's notices, not only their own. */
  readAll: boolean;
  /** May write notices at all. */
  manage: boolean;
  /** Sections they may address; null = anyone. */
  sections: string[] | null;
}

/** The notice's address for staff and families (web-2 `/notices/[id]`). */
const noticeLink = (id: string) => `/notices/${id}`;

const isLive = (n: Notice, now: Date) =>
  noticeStatus(n, now) === NoticeStatus.LIVE;

/**
 * The notice board (PRD 6.13): targeted, scheduled, pinned, expiring and
 * public notices with read receipts. The feed shows a viewer what their
 * audience reaches (`AudienceService.viewer`); publishing notifies the
 * audience once (`publishDue`, also run by the scheduler for scheduled
 * notices).
 */
@Injectable()
export class NoticeService {
  constructor(
    private readonly noticeRepo: NoticeRepository,
    private readonly readRepo: NoticeReadRepository,
    private readonly audiences: AudienceService,
    private readonly notifications: NotificationService,
    private readonly members: OrgUserService,
    private readonly files: FileService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /**
   * For the people who write notices: every one, newest first, or only
   * their own when their role is limited to their sections (`scope`), as
   * others' may be meant for one family.
   */
  async list(
    filter: FilterNoticeDto,
    scope: NoticeScope,
  ): Promise<Paginated<ManagedNoticeDto>> {
    const now = new Date();
    const base: FindOptionsWhere<Notice> = {
      ...(filter.q?.trim() && {
        title: ILike(`%${filter.q.trim().replace(/[\\%_]/g, '\\$&')}%`),
      }),
      ...(scope.readAll ? {} : { createdBy: this.me() }),
    };
    const live = { ...base, publishAt: LessThanOrEqual(now) };
    const where: Record<NoticeStatus, FindOptionsWhere<Notice>[]> = {
      [NoticeStatus.SCHEDULED]: [{ ...base, publishAt: MoreThan(now) }],
      [NoticeStatus.LIVE]: [
        { ...live, expiresAt: IsNull() },
        { ...live, expiresAt: MoreThan(now) },
      ],
      [NoticeStatus.EXPIRED]: [{ ...base, expiresAt: LessThanOrEqual(now) }],
    };
    const page = await this.noticeRepo.findPage(
      {
        where: filter.status ? where[filter.status] : base,
        order: { publishAt: 'DESC', id: 'ASC' },
      },
      filter,
    );
    return new Paginated(
      await this.manage(page.items, scope),
      page.meta.total,
      page.meta,
    );
  }

  /** One notice for its writers and checkers, published or not. */
  async details(id: string, scope: NoticeScope): Promise<ManagedNoticeDto> {
    return (await this.manage([await this.readable(id, scope)], scope))[0];
  }

  /** What the viewer's audience reaches, pinned first, with read flags. */
  async feed(
    userId: string,
    page: { page?: number; limit?: number } = {},
  ): Promise<Paginated<NoticeFeedItemDto>> {
    const now = new Date();
    const viewer = await this.audiences.viewer(userId);
    const visible = (
      await this.noticeRepo.find({
        where: { publishAt: LessThanOrEqual(now) },
        order: { pinned: 'DESC', publishAt: 'DESC' },
        take: 500,
      })
    ).filter((n) => isLive(n, now) && inAudience(n.audience, viewer));
    const { page: p = 1, limit = DEFAULT_PAGE_SIZE } = page;
    const slice = visible.slice((p - 1) * limit, p * limit);
    const read = new Set(
      slice.length
        ? (
            await this.readRepo.find({
              where: { userId, noticeId: In(slice.map((n) => n.id)) },
            })
          ).map((r) => r.noticeId)
        : [],
    );
    return new Paginated(await this.present(slice, read), visible.length, {
      page: p,
      limit,
    });
  }

  /** One notice the viewer may see (404 otherwise). */
  async findForViewer(id: string, userId: string): Promise<NoticeFeedItemDto> {
    const notice = await this.visible(id, userId);
    const read = await this.readRepo.findOne({
      where: { noticeId: id, userId },
    });
    return (await this.present([notice], new Set(read ? [id] : [])))[0];
  }

  private async visible(id: string, userId: string): Promise<Notice> {
    const notice = await this.noticeRepo.findById(id);
    if (
      !notice ||
      !isLive(notice, new Date()) ||
      !inAudience(notice.audience, await this.audiences.viewer(userId))
    ) {
      throw new NotFoundException(`Notice "${id}" not found`);
    }
    return notice;
  }

  findById(id: string): Promise<Notice> {
    return this.noticeRepo.findByIdOrFail(id);
  }

  /**
   * `scope.sections`: for a manager with assigned scope, the only
   * sections they may target (null = any audience).
   */
  async create(
    dto: CreateNoticeDto,
    scope: NoticeScope,
  ): Promise<ManagedNoticeDto> {
    const audience = checkAudience(dto.audience, scope.sections);
    this.assertPublic(dto, scope);
    await this.assertAttachments(dto.attachmentFileIds);
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : new Date();
    assertExpiry(publishAt, dto.expiresAt ? new Date(dto.expiresAt) : null);
    const notice = await this.noticeRepo.saveNew({
      title: dto.title,
      body: dto.body,
      audience,
      publishAt,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      pinned: dto.pinned ?? false,
      isPublic: dto.isPublic ?? false,
      attachmentFileIds: dto.attachmentFileIds ?? [],
      createdBy: this.context.current().userId,
      notifiedAt: null,
    });
    await this.publishDue();
    return this.details(notice.id, scope);
  }

  async update(
    id: string,
    dto: UpdateNoticeDto,
    scope: NoticeScope,
  ): Promise<ManagedNoticeDto> {
    const notice = await this.readable(id, scope);
    this.assertMayEdit(notice, scope);
    const audience = dto.audience
      ? checkAudience(dto.audience, scope.sections)
      : undefined;
    this.assertPublic(dto, scope);
    await this.assertAttachments(dto.attachmentFileIds);
    const publishAt = dto.publishAt
      ? new Date(dto.publishAt)
      : notice.publishAt;
    if (notice.notifiedAt && publishAt > new Date()) {
      throw new ConflictException({
        message: 'A published notice can’t be scheduled again',
        code: 'NOTICE_PUBLISHED',
      });
    }
    assertExpiry(
      publishAt,
      dto.expiresAt === undefined
        ? notice.expiresAt
        : dto.expiresAt
          ? new Date(dto.expiresAt)
          : null,
    );
    await this.noticeRepo.updateFields(id, {
      title: dto.title,
      body: dto.body,
      audience,
      publishAt: dto.publishAt ? new Date(dto.publishAt) : undefined,
      expiresAt:
        dto.expiresAt === undefined
          ? undefined
          : dto.expiresAt
            ? new Date(dto.expiresAt)
            : null,
      pinned: dto.pinned,
      isPublic: dto.isPublic,
      attachmentFileIds: dto.attachmentFileIds,
    });
    await this.publishDue();
    return this.details(id, scope);
  }

  async remove(id: string, scope: NoticeScope): Promise<void> {
    this.assertMayEdit(await this.readable(id, scope), scope);
    await this.noticeRepo.deleteById(id);
  }

  /** Also clears the notice's notification from the reader's bell. */
  async markRead(id: string, userId: string): Promise<void> {
    await this.visible(id, userId);
    await this.readRepo.markRead(id, userId);
    await this.notifications.markLinkRead(userId, noticeLink(id));
  }

  /** Read receipts: who the notice reaches, and who has read it. */
  async reads(id: string, scope: NoticeScope): Promise<NoticeReadsDto> {
    const notice = await this.readable(id, scope);
    const people = await this.audiences.contacts(notice.audience);
    const readAt = new Map(
      (await this.readRepo.find({ where: { noticeId: id } })).map((r) => [
        r.userId,
        r.readAt,
      ]),
    );
    const readers = people
      .flatMap(({ userId, name }) => {
        const at = readAt.get(userId);
        return at ? [{ userId, name, readAt: at }] : [];
      })
      .sort((a, b) => b.readAt.getTime() - a.readAt.getTime());
    return {
      noticeId: id,
      audience: people.length,
      read: readers.length,
      readers,
      unread: people
        .filter((p) => !readAt.has(p.userId))
        .map(({ userId, name }) => ({ userId, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  options(scope: NoticeScope): Promise<NoticeAudienceOptionsDto> {
    return this.audiences.options(scope.sections);
  }

  /** People to address by name: only for those who may write to anyone. */
  async people(q: string, scope: NoticeScope): Promise<NoticePersonDto[]> {
    if (scope.sections !== null) return [];
    return this.members.searchContacts(q.trim());
  }

  /** How many people an audience reaches, before sending. */
  async reach(dto: AudienceDto, scope: NoticeScope): Promise<NoticeReachDto> {
    const audience = checkAudience(dto, scope.sections);
    return { people: (await this.audiences.recipients(audience)).length };
  }

  async uploadAttachment(file: IncomingFile): Promise<StoredFileDto> {
    return { fileId: (await this.files.upload(file, 'attachment')).id };
  }

  /** For a reader. */
  async attachmentUrl(id: string, fileId: string, userId: string) {
    return this.linkTo(await this.visible(id, userId), fileId);
  }

  /** For the people who write notices, before it is published too. */
  async managedAttachmentUrl(id: string, fileId: string, scope: NoticeScope) {
    return this.linkTo(await this.readable(id, scope), fileId);
  }

  private async linkTo(
    notice: Notice,
    fileId: string,
  ): Promise<NoticeAttachmentLinkDto> {
    if (!notice.attachmentFileIds.includes(fileId)) {
      throw new NotFoundException('Attachment not found');
    }
    return { url: await this.files.getDownloadUrl(fileId) };
  }

  /** Public notices for the school's home page. */
  async publicNotices(limit = 20): Promise<Notice[]> {
    const now = new Date();
    return (
      await this.noticeRepo.find({
        where: { isPublic: true, publishAt: LessThanOrEqual(now) },
        order: { pinned: 'DESC', publishAt: 'DESC' },
        take: 50,
      })
    )
      .filter((n) => isLive(n, now))
      .slice(0, limit);
  }

  /** Notifies the audience of every notice that is due and not yet notified. */
  async publishDue(now = new Date()): Promise<number> {
    const due = await this.noticeRepo.find({
      where: { publishAt: LessThanOrEqual(now), notifiedAt: IsNull() },
    });
    for (const notice of due) {
      // Claim it first, so a second run doesn't notify twice.
      if (!(await this.noticeRepo.claim(notice.id, now))) continue;
      if (notice.expiresAt && notice.expiresAt <= now) continue;
      await this.notifications.notify({
        userIds: await this.audiences.recipients(notice.audience),
        key: 'noticePublished',
        vars: {
          title: notice.title,
          summary:
            notice.body.length > 280
              ? `${notice.body.slice(0, 277)}…`
              : notice.body,
        },
        link: noticeLink(notice.id),
        data: { noticeId: notice.id },
      });
    }
    return due.length;
  }

  /** A notice within `scope` (404 otherwise). */
  private async readable(id: string, scope: NoticeScope): Promise<Notice> {
    const notice = await this.findById(id);
    if (!scope.readAll && notice.createdBy !== this.me()) {
      throw new NotFoundException(`Notice "${id}" not found`);
    }
    return notice;
  }

  private me(): string {
    return this.context.current().userId!;
  }

  private mayEdit(notice: Notice, scope: NoticeScope): boolean {
    return (
      scope.manage &&
      (scope.sections === null || notice.createdBy === this.me())
    );
  }

  private assertMayEdit(notice: Notice, scope: NoticeScope) {
    if (!this.mayEdit(notice, scope)) {
      throw new ForbiddenException({
        message: 'You can only change your own notices',
        code: 'NOT_YOUR_NOTICE',
      });
    }
  }

  /** The public home page speaks for the whole school. */
  private assertPublic(dto: { isPublic?: boolean }, scope: NoticeScope) {
    if (dto.isPublic && scope.sections !== null) {
      throw new ForbiddenException({
        message: 'Only school-wide managers can put a notice on the home page',
        code: 'NOTICE_PUBLIC_SCHOOL_WIDE',
      });
    }
  }

  /** Only files uploaded as attachments, never another record's file. */
  private async assertAttachments(ids: string[] = []) {
    if (!ids.length) return;
    const files = await this.files.findByIds(ids);
    const ok = new Set(
      files.filter((f) => f.purpose === 'attachment').map((f) => f.id),
    );
    if (ids.some((id) => !ok.has(id))) {
      throw new BadRequestException({
        message: 'An attachment must be uploaded first',
        code: 'INVALID_ATTACHMENT',
      });
    }
  }

  /** Author names and attachment details of some notices, by id. */
  private async extras(notices: Notice[]) {
    const authors = new Map(
      (
        await this.members.activeContacts([
          ...new Set(notices.flatMap((n) => n.createdBy ?? [])),
        ])
      ).map((c) => [c.userId, c.name]),
    );
    const files = new Map(
      (
        await this.files.findByIds([
          ...new Set(notices.flatMap((n) => n.attachmentFileIds)),
        ])
      ).map((f) => [f.id, f]),
    );
    return (n: Notice) => ({
      authorName: (n.createdBy && authors.get(n.createdBy)) || null,
      attachments: n.attachmentFileIds.flatMap((id): NoticeAttachmentDto[] => {
        const f = files.get(id);
        return f
          ? [{ fileId: id, name: f.originalName, mime: f.mime, size: f.size }]
          : [];
      }),
    });
  }

  private async present(
    notices: Notice[],
    read: Set<string>,
  ): Promise<NoticeFeedItemDto[]> {
    const extra = await this.extras(notices);
    return notices.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      pinned: n.pinned,
      publishAt: n.publishAt,
      read: read.has(n.id),
      ...extra(n),
    }));
  }

  private async manage(
    notices: Notice[],
    scope: NoticeScope,
  ): Promise<ManagedNoticeDto[]> {
    const extra = await this.extras(notices);
    const names = await this.audiences.names(notices.map((n) => n.audience));
    return notices.map((n) =>
      Object.assign(n, extra(n), {
        status: noticeStatus(n),
        audienceTargets: n.audience.ids.flatMap((id) => {
          const name = names.get(id);
          return name === undefined ? [] : [{ id, name }];
        }),
        canEdit: this.mayEdit(n, scope),
      }),
    );
  }
}

function assertExpiry(publishAt: Date, expiresAt: Date | null) {
  if (expiresAt && expiresAt <= publishAt) {
    throw new BadRequestException({
      message: 'A notice must expire after it is published',
      code: 'NOTICE_EXPIRES_TOO_EARLY',
    });
  }
}

function checkAudience(
  dto: { type: Audience['type']; ids?: string[] },
  allowedSections: string[] | null,
): Audience {
  const ids = [...new Set(dto.ids ?? [])];
  if (NEEDS_IDS.has(dto.type) && !ids.length) {
    throw new BadRequestException({
      message: `A ${dto.type} audience needs ids`,
      code: 'AUDIENCE_IDS_REQUIRED',
    });
  }
  if (
    allowedSections !== null &&
    (dto.type !== 'section' || ids.some((id) => !allowedSections.includes(id)))
  ) {
    throw new ForbiddenException({
      message: 'You can send notices only to the sections you teach',
      code: 'AUDIENCE_OUT_OF_SCOPE',
    });
  }
  return { type: dto.type, ids: NEEDS_IDS.has(dto.type) ? ids : [] };
}
