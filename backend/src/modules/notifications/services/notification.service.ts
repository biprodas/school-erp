import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FindOptionsWhere, IsNull } from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { JobQueue, QUEUES } from '~/shared/queue';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import {
  NOTIFICATION_EVENTS,
  type NotificationEvent,
} from '~/modules/settings/settings.types';
import { LOCALES } from '~/shared/locale/locales';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { OrgUserService } from '~/modules/users/services/org-user.service';
import {
  DeliveryLogEntryDto,
  FilterDeliveryLogDto,
  FilterNotificationDto,
  NotificationTemplateDto,
  ReadAllDto,
  SaveTemplateDto,
  UnreadCountDto,
} from '../dto/notification.dto';
import type {
  Notification,
  NotificationTemplate,
} from '../entities/notification.entity';
import {
  DEFAULT_TEMPLATES,
  render,
  type TemplateChannel,
  type TemplateLocale,
  type TemplateText,
  TEMPLATE_VARIABLES,
  unknownVariables,
  UPCOMING_NOTIFICATIONS,
} from '../notification-templates';
import {
  DeliveryLogRepository,
  NotificationRepository,
  NotificationTemplateRepository,
} from '../repositories/notification.repositories';

export const EMAIL_DELIVERY_JOB = 'deliver-email';

export type TemplateVars = Record<string, string | number>;

const present = (
  {
    key,
    channel,
    locale,
  }: Pick<NotificationTemplateDto, 'key' | 'channel' | 'locale'>,
  own: NotificationTemplate | undefined,
  enabled: boolean,
): NotificationTemplateDto => {
  const text = DEFAULT_TEMPLATES[key][locale];
  return {
    id: own?.id ?? null,
    key,
    channel,
    locale,
    subject: own?.subject ?? text.subject,
    body: own?.body ?? text.body,
    defaultSubject: text.subject,
    defaultBody: text.body,
    variables: [...TEMPLATE_VARIABLES[key]],
    enabled,
    upcoming: UPCOMING_NOTIFICATIONS.has(key),
  };
};

export interface NotifyInput {
  userIds: string[];
  key: NotificationEvent;
  /** Shared variables, or per recipient. */
  vars: TemplateVars | ((userId: string) => TemplateVars);
  link?: string | null;
  data?: Record<string, unknown>;
}

/**
 * Notifications (PRD 6.13 Phase 1a): one call per event writes the in-app
 * rows and queues the emails, as the school's settings allow for that
 * event (`notifications.events`). Texts come from the school's templates,
 * else the code defaults, in the school's language. Every message is
 * logged in `delivery_logs` (the communication log); emails are sent by a
 * retried job. SMS and push plug in here in Phase 1b.
 */
@Injectable()
export class NotificationService {
  private templateCache?: Promise<NotificationTemplate[]>;

  constructor(
    private readonly notificationRepo: NotificationRepository,
    private readonly templateRepo: NotificationTemplateRepository,
    private readonly logRepo: DeliveryLogRepository,
    private readonly members: OrgUserService,
    private readonly settings: SettingsService,
    private readonly queue: JobQueue,
    private readonly context: RequestContext,
    private readonly audit: AuditService,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  async notify(input: NotifyInput): Promise<{ inApp: number; email: number }> {
    const prefs = (await this.settings.getSection('notifications')).events[
      input.key
    ];
    const locale = (await this.settings.getSection('locale')).language;
    const contacts = await this.members.activeContacts([
      ...new Set(input.userIds),
    ]);
    const varsFor = (userId: string) =>
      typeof input.vars === 'function' ? input.vars(userId) : input.vars;

    let inApp = 0;
    if (prefs.inApp && contacts.length) {
      const text = await this.text(input.key, 'inApp', locale);
      const rows = contacts.map((c) => {
        const vars = varsFor(c.userId);
        return {
          userId: c.userId,
          type: input.key,
          title: render(text.subject, vars).slice(0, 200),
          body: render(text.body, vars),
          link: input.link ?? null,
          data: input.data ?? {},
          readAt: null,
        };
      });
      await this.notificationRepo.insertMany(rows);
      await this.logRepo.insertMany(
        rows.map((r) => ({
          channel: 'in_app',
          userId: r.userId,
          recipient: r.userId,
          templateKey: input.key,
          subject: r.title,
          body: r.body,
          link: r.link,
          status: 'sent',
          providerMessageId: null,
          error: null,
          attempts: 1,
          sentAt: new Date(),
        })),
      );
      inApp = rows.length;
    }

    let email = 0;
    const withEmail = contacts.filter((c) => !!c.email);
    if (prefs.email && withEmail.length) {
      const text = await this.text(input.key, 'email', locale);
      const logs = await this.logRepo.insertMany(
        withEmail.map((c) => {
          const vars = varsFor(c.userId);
          return {
            channel: 'email',
            userId: c.userId,
            recipient: c.email!,
            templateKey: input.key,
            subject: render(text.subject, vars).slice(0, 200),
            body: render(text.body, vars),
            link: input.link ?? null,
            status: 'queued',
            providerMessageId: null,
            error: null,
            attempts: 0,
            sentAt: null,
          };
        }),
      );
      for (const log of logs) {
        await this.queue.enqueue(
          QUEUES.notifications,
          EMAIL_DELIVERY_JOB,
          {
            orgId: this.ds.orgId,
            actorUserId: this.context.current().userId,
            data: { deliveryLogId: log.id },
          },
          { attempts: 3 },
        );
      }
      email = logs.length;
    }
    return { inApp, email };
  }

  // --- The viewer's notifications --------------------------------------------

  findMine(
    userId: string,
    filter: FilterNotificationDto,
  ): Promise<Paginated<Notification>> {
    const where: FindOptionsWhere<Notification> = { userId };
    if (filter.unreadOnly) where.readAt = IsNull();
    return this.notificationRepo.findPage(
      { where, order: { createdAt: 'DESC', id: 'DESC' } },
      filter,
    );
  }

  async unreadCount(userId: string): Promise<UnreadCountDto> {
    return {
      unread: await this.notificationRepo.count({
        where: { userId, readAt: IsNull() },
      }),
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    const n = await this.notificationRepo.findOne({ where: { id, userId } });
    if (!n) throw new NotFoundException('Notification not found');
    if (!n.readAt) await this.notificationRepo.markRead({ id, userId });
  }

  /** Marks the user's notifications that open `link` read. */
  async markLinkRead(userId: string, link: string): Promise<void> {
    await this.notificationRepo.markRead({ userId, link, readAt: IsNull() });
  }

  async markAllRead(userId: string): Promise<ReadAllDto> {
    return {
      updated: await this.notificationRepo.markRead({
        userId,
        readAt: IsNull(),
      }),
    };
  }

  // --- Templates and the communication log ------------------------------------

  /** Every key, channel and language: the school's text or the default. */
  async templates(): Promise<NotificationTemplateDto[]> {
    const own = await this.templateRepo.find();
    const { events } = await this.settings.getSection('notifications');
    return NOTIFICATION_EVENTS.flatMap((key) =>
      (['inApp', 'email'] as const).flatMap((channel) =>
        LOCALES.map((locale) =>
          present(
            { key, channel, locale },
            own.find(
              (t) =>
                t.key === key && t.channel === channel && t.locale === locale,
            ),
            events[key][channel],
          ),
        ),
      ),
    );
  }

  /** Refuses placeholders that would reach people unfilled. */
  async saveTemplate(dto: SaveTemplateDto): Promise<NotificationTemplateDto> {
    const unknown = unknownVariables(dto.key, `${dto.subject} ${dto.body}`);
    if (unknown.length) {
      throw new BadRequestException({
        message: `Unknown placeholders: ${unknown.map((n) => `{${n}}`).join(', ')}`,
        code: 'UNKNOWN_PLACEHOLDER',
      });
    }
    const { key, channel, locale, subject, body } = dto;
    const saved = await this.ds.runInTransaction(async () => {
      const existing = await this.templateRepo.findOne({
        where: { key, channel, locale },
      });
      const before = existing
        ? { subject: existing.subject, body: existing.body }
        : null;
      const row = existing
        ? await this.templateRepo.save(Object.assign(existing, dto))
        : await this.templateRepo.saveNew(dto);
      await this.audit.record({
        action: AUDIT_ACTIONS.NOTIFICATION_TEMPLATE_UPDATED,
        entityType: 'notification_template',
        entityId: row.id,
        before,
        after: { key, channel, locale, subject, body },
      });
      return row;
    });
    this.templateCache = undefined;
    const { events } = await this.settings.getSection('notifications');
    return present({ key, channel, locale }, saved, events[key][channel]);
  }

  /** Back to the code default. */
  async resetTemplate(id: string): Promise<void> {
    await this.ds.runInTransaction(async () => {
      const { key, channel, locale, subject, body } =
        await this.templateRepo.findByIdOrFail(id);
      await this.templateRepo.deleteById(id);
      await this.audit.record({
        action: AUDIT_ACTIONS.NOTIFICATION_TEMPLATE_RESET,
        entityType: 'notification_template',
        entityId: id,
        before: { key, channel, locale, subject, body },
        after: null,
      });
    });
    this.templateCache = undefined;
  }

  async log(
    filter: FilterDeliveryLogDto,
  ): Promise<Paginated<DeliveryLogEntryDto>> {
    const { timeZone } = await this.settings.getSection('locale');
    return this.logRepo.search(filter, timeZone);
  }

  private async text(
    key: NotificationEvent,
    channel: TemplateChannel,
    locale: TemplateLocale,
  ): Promise<TemplateText> {
    this.templateCache ??= this.templateRepo.find();
    const custom = (await this.templateCache).find(
      (t) => t.key === key && t.channel === channel && t.locale === locale,
    );
    return custom ?? DEFAULT_TEMPLATES[key][locale];
  }
}
