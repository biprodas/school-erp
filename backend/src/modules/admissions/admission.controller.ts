import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { Idempotent } from '~/modules/idempotency/idempotent.decorator';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import {
  PERMISSIONS,
  type PermissionKey,
} from '~/modules/rbac/permissions.catalog';
import { AdmissionService } from './admission.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import {
  AdmissionOptionsDto,
  AdmissionResultDto,
  AdmitStudentDto,
} from './dto/admit-student.dto';

@ApiTags('Tenant / Admissions')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('admissions')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdmissionController {
  constructor(
    private readonly admissions: AdmissionService,
    private readonly scope: AccessScope,
    private readonly settings: SettingsService,
  ) {}

  /** Whether a student ID may be typed in (else it is generated). */
  @Get('options')
  @RequirePermissions(PERMISSIONS.STUDENTS_CREATE)
  @ResponseMessage('Admission options')
  async options(): Promise<AdmissionOptionsDto> {
    const numbering = await this.settings.getSection('numbering');
    return { allowManualStudentId: numbering.allowManualStudentId };
  }

  /**
   * Admits a student: the student, their guardians and their enrollment in
   * one transaction. Needs `enrollments:create` too, and `guardians:create`
   * when guardians are given. Retry with the same `Idempotency-Key`.
   */
  @Post()
  @Idempotent()
  @ApiCreatedResponse({ type: AdmissionResultDto })
  @RequirePermissions(PERMISSIONS.STUDENTS_CREATE)
  @ResponseMessage('Student admitted')
  async admit(@Body() dto: AdmitStudentDto): Promise<AdmissionResultDto> {
    await this.require(PERMISSIONS.ENROLLMENTS_CREATE);
    if (dto.guardians?.length) await this.require(PERMISSIONS.GUARDIANS_CREATE);
    return this.admissions.admit(dto, {
      canOverrideCapacity: await this.scope.can(
        PERMISSIONS.ENROLLMENTS_OVERRIDE_CAPACITY,
      ),
      canWriteGuardianNid: await this.scope.can(
        PERMISSIONS.GUARDIANS_READ_SENSITIVE,
      ),
    });
  }

  private async require(key: PermissionKey) {
    if (!(await this.scope.can(key))) {
      // As PermissionsGuard would answer for a route requiring it.
      throw new ForbiddenException(`Missing required permission: ${key}`);
    }
  }
}
