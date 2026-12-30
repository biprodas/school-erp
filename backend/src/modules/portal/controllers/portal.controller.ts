import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '~/common/auth/auth-user';
import { CurrentUser } from '~/common/decorators/current-user.decorator';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { DownloadLinkDto } from '~/common/dto/download-link.dto';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { UPLOAD_THROTTLE } from '~/common/throttling/throttle.constants';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import {
  ReportCardLinkDto,
  ResultRowDto,
} from '~/modules/exams/dto/result-view.dto';
import {
  FileUpload,
  requireFile,
  UPLOAD_BODY,
} from '~/modules/files/file-upload.interceptor';
import { NoticeFeedItemDto } from '~/modules/notices/dto/notice-view.dto';
import { NoticeService } from '~/modules/notices/services/notice.service';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  PortalAttendanceQueryDto,
  PortalHandoffDto,
  PortalLeaveDto,
  PortalReceiptPdfDto,
} from '../dto/portal.dto';
import { PortalAttendanceDto } from '../dto/portal-attendance.dto';
import { PortalFeesDto } from '../dto/portal-fees.dto';
import { PortalLeaveRequestDto } from '../dto/portal-leave.dto';
import { PortalResultsDto } from '../dto/portal-result.dto';
import { PortalAccessService } from '../services/portal-access.service';
import { PortalService } from '../services/portal.service';
import { ApiPaginatedResponse } from '~/common/decorators/api-response.decorators';

/**
 * The guardian and student portal (PRD 6.14). Every route needs
 * `portal:access` and reaches only the user's own children; any other
 * student is 404.
 */
@ApiTags('Tenant / Portal')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('portal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PERMISSIONS.PORTAL_ACCESS)
export class PortalController {
  constructor(
    private readonly access: PortalAccessService,
    private readonly portal: PortalService,
    private readonly notices: NoticeService,
  ) {}

  /** This school's children (a student sees themself). */
  @Get('children')
  @ResponseMessage('Children')
  children() {
    return this.access.children();
  }

  /** Children at the user's other schools, with the host to switch to. */
  @Get('schools')
  @ResponseMessage('Other schools')
  schools() {
    return this.access.otherSchools();
  }

  /** A one-time code to switch to another school (`redirectUrl`). */
  @Post('handoff')
  @HttpCode(200)
  @ResponseMessage('Handoff code issued')
  handoff(@Body() dto: PortalHandoffDto) {
    return this.access.handoff(dto.orgId);
  }

  @Get('children/:id/dashboard')
  @ResponseMessage('Child dashboard')
  dashboard(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.portal.dashboard(id, user.userId);
  }

  @Get('children/:id/attendance')
  @ResponseMessage('Attendance')
  attendance(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PortalAttendanceQueryDto,
  ): Promise<PortalAttendanceDto> {
    return this.portal.attendance(id, query.month);
  }

  @Get('children/:id/results')
  @ResponseMessage('Results')
  results(@Param('id', ParseUUIDPipe) id: string): Promise<PortalResultsDto> {
    return this.portal.results(id);
  }

  @Get('children/:id/results/:resultId')
  @ResponseMessage('Result')
  result(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
  ): Promise<ResultRowDto> {
    return this.portal.result(id, resultId);
  }

  @Get('children/:id/results/:resultId/report-card')
  @ResponseMessage('Download link')
  reportCard(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
  ): Promise<ReportCardLinkDto> {
    return this.portal.reportCard(id, resultId);
  }

  /** Invoices and the balance. */
  @Get('children/:id/fees')
  @ResponseMessage('Fees')
  fees(@Param('id', ParseUUIDPipe) id: string): Promise<PortalFeesDto> {
    return this.portal.fees(id);
  }

  /** The child's leave requests, latest first. */
  @ApiPaginatedResponse(PortalLeaveRequestDto)
  @Get('children/:id/leave')
  @ResponseMessage('Leave requests')
  leaves(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() page: PaginationQueryDto,
  ) {
    return this.portal.leaves(id, page);
  }

  /** The class teacher approves or rejects it. */
  @Post('children/:id/leave')
  @ResponseMessage('Leave requested')
  applyLeave(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalLeaveDto,
  ): Promise<PortalLeaveRequestDto> {
    return this.portal.applyLeave(id, dto);
  }

  /** Multipart `file` (image or PDF), while the request is pending. */
  @Post('children/:id/leave/:leaveId/attachment')
  @HttpCode(200)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileUpload('attachment'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(UPLOAD_BODY)
  @ResponseMessage('Attachment added')
  attachToLeave(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('leaveId', ParseUUIDPipe) leaveId: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<PortalLeaveRequestDto> {
    return this.portal.attachToLeave(id, leaveId, requireFile(file));
  }

  @Get('children/:id/leave/:leaveId/attachment')
  @ResponseMessage('Download link')
  leaveAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('leaveId', ParseUUIDPipe) leaveId: string,
  ): Promise<DownloadLinkDto> {
    return this.portal.leaveAttachment(id, leaveId);
  }

  /** Withdraws a pending request. */
  @Post('children/:id/leave/:leaveId/cancel')
  @HttpCode(200)
  @ResponseMessage('Leave request withdrawn')
  cancelLeave(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('leaveId', ParseUUIDPipe) leaveId: string,
  ): Promise<PortalLeaveRequestDto> {
    return this.portal.cancelLeave(id, leaveId);
  }

  /** Payments for any of the user's children, with receipts. */
  @Get('payments')
  @ResponseMessage('Payments')
  payments() {
    return this.portal.payments();
  }

  /** A receipt PDF (job); poll `GET /jobs/:id`. */
  @Post('receipts/:id/pdf')
  @HttpCode(HttpStatus.ACCEPTED)
  @ResponseMessage('Receipt PDF started')
  receiptPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PortalReceiptPdfDto,
  ) {
    return this.portal.receiptPdf(id, dto.paper ?? 'A4');
  }

  @ApiPaginatedResponse(NoticeFeedItemDto)
  @Get('notices')
  @ResponseMessage('Notices')
  noticesFeed(
    @CurrentUser() user: AuthUser,
    @Query() page: PaginationQueryDto,
  ) {
    return this.notices.feed(user.userId, page);
  }

  @Get('notices/:id')
  @ResponseMessage('Notice')
  notice(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NoticeFeedItemDto> {
    return this.notices.findForViewer(id, user.userId);
  }
}
