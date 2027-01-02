import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { PlatformJwtAuthGuard } from '~/common/guards/platform-jwt-auth.guard';
import { PlatformPermissionsGuard } from '~/common/guards/platform-permissions.guard';
import { RequirePlatformPermissions } from '~/common/decorators/require-platform-permissions.decorator';
import { PLATFORM_PERMISSIONS } from '~/common/auth/platform-permissions';
import { FilterPlatformAuditLogDto } from '../dto/filter-audit-log.dto';
import { PlatformAuditLogService } from '../services/platform-audit-log.service';
import { ApiPaginatedResponse } from '~/common/decorators/api-response.decorators';
import { PlatformAuditLogEntryDto } from '../dto/audit-log-entry.dto';

@ApiTags('Platform / Audit log')
@ApiBearerAuth('platform-jwt')
@Controller('platform/audit-logs')
@UseGuards(PlatformJwtAuthGuard, PlatformPermissionsGuard)
@RequirePlatformPermissions(PLATFORM_PERMISSIONS.AUDIT_READ)
export class PlatformAuditLogController {
  constructor(private readonly auditLog: PlatformAuditLogService) {}

  /** The platform audit log, newest first (`audit:read`). */
  @ApiPaginatedResponse(PlatformAuditLogEntryDto)
  @Get()
  @ResponseMessage('Platform audit log')
  findAll(@Query() filter: FilterPlatformAuditLogDto) {
    return this.auditLog.findFiltered(filter);
  }
}
