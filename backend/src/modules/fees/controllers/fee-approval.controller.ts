import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { JwtAuthGuard } from '~/modules/auth/guards/jwt-auth.guard';
import { RequireModule } from '~/modules/plans/decorators/require-module.decorator';
import { PLAN_MODULES } from '~/modules/plans/plans.catalog';
import { RequirePermissions } from '~/modules/rbac/decorators/require-permissions.decorator';
import { PermissionsGuard } from '~/modules/rbac/guards/permissions.guard';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { PendingApprovalsDto } from '../dto/approval.dto';
import { AdjustmentService } from '../services/adjustment.service';
import { StudentDiscountService } from '../services/student-discount.service';

/** What waits for an approver (the sidebar badge). */
@ApiTags('Tenant / Fees')
@ApiBearerAuth('tenant-jwt')
@ApiHeader({
  name: 'x-tenant-id',
  required: true,
  description: 'Tenant identifier',
})
@Controller('fee-approvals')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireModule(PLAN_MODULES.FEES)
export class FeeApprovalController {
  constructor(
    private readonly adjustments: AdjustmentService,
    private readonly discounts: StudentDiscountService,
  ) {}

  @Get('pending')
  @RequirePermissions(PERMISSIONS.FEES_APPROVE_WAIVER)
  @ResponseMessage('Pending approvals')
  async pending(): Promise<PendingApprovalsDto> {
    const [adjustments, discounts] = await Promise.all([
      this.adjustments.pendingCount(),
      this.discounts.pendingCount(),
    ]);
    return { adjustments, discounts };
  }
}
