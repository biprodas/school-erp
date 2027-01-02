import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { PlatformAuditService } from '~/modules/audit/services/platform-audit.service';
import { Organization } from '~/modules/organizations/entities/organization.entity';
import type { PlanCatalogDto, PlanDto, UpdatePlanDto } from '../dto/plan.dto';
import { Plan } from '../entities/plan.entity';
import { ADD_ON_MODULES, ALL_PLAN_MODULES, PlanCode } from '../plans.catalog';
import { EntitlementService } from './entitlement.service';

/** What the platform audit log keeps of a plan. */
const snapshot = (plan: Plan) => ({
  name: plan.name,
  pricePerStudent: plan.pricePerStudent,
  minFee: plan.minFee,
  modules: [...plan.modules],
  limits: { ...plan.limits },
});

/** The plan catalog for the platform console (PRD 6.1). */
@Injectable()
export class PlanService {
  constructor(
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Organization)
    private readonly organizations: Repository<Organization>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly entitlements: EntitlementService,
    private readonly platformAudit: PlatformAuditService,
  ) {}

  async catalog(): Promise<PlanCatalogDto> {
    const [plans, counts] = await Promise.all([
      this.plans.find({ order: { sortOrder: 'ASC' } }),
      this.schoolCounts(),
    ]);
    return {
      plans: plans.map((plan) => toDto(plan, counts)),
      modules: [...ALL_PLAN_MODULES],
      addOnModules: [...ADD_ON_MODULES],
    };
  }

  /** Applies to every school on the plan at once (and to trials, for Standard). */
  async update(code: string, dto: UpdatePlanDto): Promise<PlanDto> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const plan = await manager.findOne(Plan, {
        where: { code },
        lock: { mode: 'pessimistic_write' },
      });
      if (!plan) {
        throw new NotFoundException({
          message: 'Plan not found',
          code: 'PLAN_NOT_FOUND',
        });
      }
      const before = snapshot(plan);
      plan.name = dto.name ?? plan.name;
      plan.pricePerStudent = dto.pricePerStudent ?? plan.pricePerStudent;
      plan.minFee = dto.minFee ?? plan.minFee;
      plan.modules = dto.modules ?? plan.modules;
      plan.limits = { ...(dto.limits ?? plan.limits) };
      const result = await manager.save(plan);
      await this.platformAudit.record(
        {
          action: AUDIT_ACTIONS.PLAN_UPDATED,
          entityType: 'plan',
          entityId: plan.id,
          before,
          after: snapshot(result),
        },
        manager,
      );
      return result;
    });
    this.entitlements.invalidate();
    return toDto(saved, await this.schoolCounts());
  }

  /** Schools by plan id; the key `null` is schools without one. */
  private async schoolCounts(): Promise<Map<string | null, number>> {
    const rows = await this.organizations
      .createQueryBuilder('o')
      .select('o.planId', 'planId')
      .addSelect('count(*)', 'n')
      .groupBy('o.planId')
      .getRawMany<{ planId: string | null; n: string }>();
    return new Map(rows.map((row) => [row.planId, Number(row.n)]));
  }
}

function toDto(plan: Plan, counts: Map<string | null, number>): PlanDto {
  const own = counts.get(plan.id) ?? 0;
  // Schools without a plan are on Free.
  const unassigned =
    plan.code === (PlanCode.FREE as string) ? (counts.get(null) ?? 0) : 0;
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    pricePerStudent: plan.pricePerStudent,
    minFee: plan.minFee,
    currency: plan.currency,
    modules: plan.modules,
    limits: plan.limits,
    schoolCount: own + unassigned,
  };
}
