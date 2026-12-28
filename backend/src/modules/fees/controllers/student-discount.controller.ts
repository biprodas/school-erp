import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import {
  DecisionDto,
  FilterStudentDiscountDto,
  RequestStudentDiscountDto,
} from '../dto/fee-setup.dto';
import { StudentDiscountService } from '../services/student-discount.service';
import { StudentDiscountListItemDto } from '../dto/approval.dto';
import { StudentDiscount } from '../entities/discount.entity';
import { ApiPaginatedResponse } from '~/common/decorators/api-response.decorators';
import { AccessScope } from '~/modules/access-scope/access-scope.service';
import { StudentScope } from '~/modules/students/services/student-scope.service';

/** Discounts for students; they apply once approved. */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('student-discounts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class StudentDiscountController {
  constructor(
    private readonly discounts: StudentDiscountService,
    private readonly scope: AccessScope,
    private readonly students: StudentScope,
  ) {}

  /**
   * Newest first. Callers limited to some sections must name one of their
   * students.
   */
  @ApiPaginatedResponse(StudentDiscountListItemDto)
  @Get()
  @RequirePermissions(PERMISSIONS.FEES_READ)
  @ResponseMessage('Student discounts')
  async findAll(@Query() filter: FilterStudentDiscountDto) {
    if (filter.studentId) {
      await this.students.assert(PERMISSIONS.FEES_READ, filter.studentId);
    }
    const scoped = (await this.scope.sections(PERMISSIONS.FEES_READ)) !== null;
    return this.discounts.list(filter, scoped);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.FEES_ADJUST)
  @ResponseMessage('Discount requested')
  async request(
    @Body() dto: RequestStudentDiscountDto,
  ): Promise<StudentDiscount> {
    await this.students.assert(PERMISSIONS.FEES_ADJUST, dto.studentId);
    return this.discounts.request(dto);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.FEES_APPROVE_WAIVER)
  @ResponseMessage('Discount approved')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ): Promise<StudentDiscount> {
    return this.discounts.approve(id, dto);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.FEES_APPROVE_WAIVER)
  @ResponseMessage('Discount rejected')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ): Promise<StudentDiscount> {
    return this.discounts.reject(id, dto);
  }
}
