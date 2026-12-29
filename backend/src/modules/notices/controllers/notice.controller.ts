import { Throttle } from '@nestjs/throttler';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '~/common/auth/auth-user';
import { CurrentUser } from '~/common/decorators/current-user.decorator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import {
  FileUpload,
  requireFile,
  UPLOAD_BODY,
} from '~/modules/files/file-upload.interceptor';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  AudienceDto,
  CreateNoticeDto,
  FilterNoticeDto,
  SearchNoticePeopleDto,
  UpdateNoticeDto,
} from '../dto/notice.dto';
import type { NoticeScope } from '../services/notice.service';
import { NoticeService } from '../services/notice.service';
import {
  ApiEmptyResponse,
  ApiPaginatedResponse,
} from '~/common/decorators/api-response.decorators';
import {
  ManagedNoticeDto,
  NoticeAttachmentLinkDto,
  NoticeAudienceOptionsDto,
  NoticeFeedItemDto,
  NoticePersonDto,
  NoticeReachDto,
  NoticeReadsDto,
} from '../dto/notice-view.dto';

/**
 * The notice board (PRD 6.13). The feed is for every member (staff and
 * portal); writing needs `notices:manage` (teachers: their sections).
 */
@ApiTags('Tenant / Notices')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('notices')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class NoticeController {
  constructor(
    private readonly notices: NoticeService,
    private readonly scope: AccessScope,
  ) {}

  /** The notices the signed-in user's audience reaches. */
  @ApiPaginatedResponse(NoticeFeedItemDto)
  @Get('feed')
  @ResponseMessage('Notice feed')
  feed(@CurrentUser() user: AuthUser, @Query() page: PaginationQueryDto) {
    return this.notices.feed(user.userId, page);
  }

  /** For writers and checkers (a teacher: only their own). */
  @ApiPaginatedResponse(ManagedNoticeDto)
  @Get()
  @RequirePermissions(PERMISSIONS.NOTICES_READ, PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Notices')
  async findAll(@Query() filter: FilterNoticeDto) {
    return this.notices.list(filter, await this.access());
  }

  /** What the caller may address a notice to. */
  @Get('audiences')
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Audiences')
  async audiences(): Promise<NoticeAudienceOptionsDto> {
    return this.notices.options(await this.access());
  }

  @Get('people')
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('People')
  async people(@Query() q: SearchNoticePeopleDto): Promise<NoticePersonDto[]> {
    return this.notices.people(q.q, await this.access());
  }

  /** How many people an audience reaches (nothing is sent). */
  @Post('reach')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Reach')
  async countReach(@Body() dto: AudienceDto): Promise<NoticeReachDto> {
    return this.notices.reach(dto, await this.access());
  }

  @Post()
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Notice created')
  async create(@Body() dto: CreateNoticeDto): Promise<ManagedNoticeDto> {
    return this.notices.create(dto, await this.access());
  }

  /** Multipart `file`; pass its id in `attachmentFileIds`. */
  @Post('attachments')
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('attachment'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(UPLOAD_BODY)
  @ResponseMessage('Attachment uploaded')
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.notices.uploadAttachment(requireFile(file));
  }

  /** A notice the viewer can see. */
  @Get(':id')
  @ResponseMessage('Notice')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NoticeFeedItemDto> {
    return this.notices.findForViewer(id, user.userId);
  }

  /** With its audience and status, before it is published too. */
  @Get(':id/details')
  @RequirePermissions(PERMISSIONS.NOTICES_READ, PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Notice')
  async details(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManagedNoticeDto> {
    return this.notices.details(id, await this.access());
  }

  @Get(':id/details/attachments/:fileId')
  @RequirePermissions(PERMISSIONS.NOTICES_READ, PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Download link')
  async managedAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ): Promise<NoticeAttachmentLinkDto> {
    return this.notices.managedAttachmentUrl(id, fileId, await this.access());
  }

  @ApiEmptyResponse()
  @Post(':id/read')
  @HttpCode(200)
  @ResponseMessage('Read')
  async read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.notices.markRead(id, user.userId);
  }

  @Get(':id/attachments/:fileId')
  @ResponseMessage('Download link')
  attachment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ): Promise<NoticeAttachmentLinkDto> {
    return this.notices.attachmentUrl(id, fileId, user.userId);
  }

  /** Read receipts: the audience's size and who has read it. */
  @Get(':id/reads')
  @RequirePermissions(PERMISSIONS.NOTICES_READ, PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Read receipts')
  async reads(@Param('id', ParseUUIDPipe) id: string): Promise<NoticeReadsDto> {
    return this.notices.reads(id, await this.access());
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Notice updated')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateNoticeDto,
  ): Promise<ManagedNoticeDto> {
    return this.notices.update(id, dto, await this.access());
  }

  @ApiEmptyResponse()
  @Delete(':id')
  @RequirePermissions(PERMISSIONS.NOTICES_MANAGE)
  @ResponseMessage('Notice deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.notices.remove(id, await this.access());
  }

  private async access(): Promise<NoticeScope> {
    const manage = await this.scope.can(PERMISSIONS.NOTICES_MANAGE);
    const sections = await this.scope.sections(PERMISSIONS.NOTICES_MANAGE);
    return {
      manage,
      sections,
      readAll:
        (manage && sections === null) ||
        (await this.scope.sections(PERMISSIONS.NOTICES_READ)) === null,
    };
  }
}
