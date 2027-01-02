import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlatformJwtAuthGuard } from '~/common/guards/platform-jwt-auth.guard';
import { PlatformPermissionsGuard } from '~/common/guards/platform-permissions.guard';
import { RequirePlatformPermissions } from '~/common/decorators/require-platform-permissions.decorator';
import { PLATFORM_PERMISSIONS } from '~/common/auth/platform-permissions';
import { ResponseMessage } from '~/common/decorators/response.decorators';
import { PlanCatalogDto, PlanDto, UpdatePlanDto } from '../dto/plan.dto';
import { PlanCode } from '../plans.catalog';
import { PlanService } from '../services/plan.service';

/** The plan catalog: read by all platform staff, changed by super admins. */
@ApiTags('Platform / Plans')
@ApiBearerAuth('platform-jwt')
@Controller('platform/plans')
@UseGuards(PlatformJwtAuthGuard, PlatformPermissionsGuard)
export class PlatformPlanController {
  constructor(private readonly plans: PlanService) {}

  @Get()
  @RequirePlatformPermissions(PLATFORM_PERMISSIONS.PLANS_READ)
  @ResponseMessage('List of plans')
  findAll(): Promise<PlanCatalogDto> {
    return this.plans.catalog();
  }

  /** Changes a plan for every school on it, at once. */
  @Patch(':code')
  @RequirePlatformPermissions(PLATFORM_PERMISSIONS.PLANS_MANAGE)
  @ResponseMessage('Plan updated')
  update(
    @Param('code', new ParseEnumPipe(PlanCode)) code: PlanCode,
    @Body() dto: UpdatePlanDto,
  ): Promise<PlanDto> {
    return this.plans.update(code, dto);
  }
}
