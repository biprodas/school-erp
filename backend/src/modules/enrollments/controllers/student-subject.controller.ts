import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import {
  PERMISSIONS,
  type PermissionKey,
} from '~/modules/rbac/permissions.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { SelectSubjectDto } from '../dto/select-subject.dto';
import { EnrollmentService } from '../services/enrollment.service';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { ApiEmptyResponse } from '~/common/decorators/api-response.decorators';

@ApiTags('Tenant / Enrollments')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('enrollments/:enrollmentId/subjects')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentSubjectController {
  constructor(
    private readonly enrollmentService: EnrollmentService,
    private readonly scope: AccessScope,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.STUDENT_SUBJECTS_READ)
  @ResponseMessage('Subjects selected')
  async list(@Param('enrollmentId', ParseUUIDPipe) enrollmentId: string) {
    await this.assertEnrollment(
      PERMISSIONS.STUDENT_SUBJECTS_READ,
      enrollmentId,
    );
    return this.enrollmentService.listSubjects(enrollmentId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.STUDENT_SUBJECTS_CREATE)
  @ResponseMessage('Subject selected')
  async select(
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @Body() dto: SelectSubjectDto,
  ) {
    await this.assertEnrollment(
      PERMISSIONS.STUDENT_SUBJECTS_CREATE,
      enrollmentId,
    );
    return this.enrollmentService.selectSubject(enrollmentId, dto);
  }

  @ApiEmptyResponse()
  @Delete(':linkId')
  @RequirePermissions(PERMISSIONS.STUDENT_SUBJECTS_DELETE)
  @ResponseMessage('Subject selection removed')
  async deselect(
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
  ) {
    await this.assertEnrollment(
      PERMISSIONS.STUDENT_SUBJECTS_DELETE,
      enrollmentId,
    );
    await this.enrollmentService.deselectSubject(enrollmentId, linkId);
  }

  /** 404 for an enrollment outside the caller's sections. */
  private async assertEnrollment(key: PermissionKey, enrollmentId: string) {
    const enrollment = await this.enrollmentService.findById(enrollmentId);
    if (!(await this.scope.canAccessSection(key, enrollment.sectionId))) {
      throw new NotFoundException('Enrollment not found');
    }
  }
}
