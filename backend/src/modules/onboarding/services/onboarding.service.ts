import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Paginated } from '~/common/dto/paginated.dto';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AuditService } from '~/modules/audit/services/audit.service';
import { FeeSetupService } from '~/modules/fees/services/fee-setup.service';
import { GradingService } from '~/modules/grading/services/grading.service';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { ClassService } from '~/modules/classes/class.service';
import { SectionService } from '~/modules/sections/section.service';
import { ClassSubjectService } from '~/modules/class-curriculum/services/class-subject.service';
import { EmployeeService } from '~/modules/employees/employee.service';
import { OrgUserService } from '~/modules/users/services/org-user.service';
import { OrganizationService } from '~/modules/organizations/services/organization.service';
import { EntitlementService } from '~/modules/plans/services/entitlement.service';
import { PLAN_MODULES, type PlanModule } from '~/modules/plans/plans.catalog';

export type OnboardingStepKey =
  | 'profile'
  | 'session'
  | 'classes'
  | 'curriculum'
  | 'grading'
  | 'fees'
  | 'staff';

export interface OnboardingStep {
  key: OnboardingStepKey;
  title: string;
  /** Frontend path of the screen that completes it. */
  link: string;
  /** Needed before `POST /onboarding/complete`. */
  required: boolean;
  /** False when the feature behind the step isn't in the school's plan. */
  available: boolean;
  done: boolean;
}

/** `GET /onboarding/progress`: the checklist without titles or links. */
export interface OnboardingProgress {
  steps: Pick<OnboardingStep, 'key' | 'required' | 'done'>[];
  percentage: number;
  completedAt: Date | null;
}

export interface OnboardingChecklist {
  steps: OnboardingStep[];
  /** Done steps out of the available ones, 0–100. */
  percentage: number;
  /** Every required step is done, so the school can complete onboarding. */
  canComplete: boolean;
  completedAt: Date | null;
}

type StepDefinition = Omit<OnboardingStep, 'done' | 'available'> & {
  /** Plan module the step's endpoints are gated on, if any. */
  module?: PlanModule;
};

/** The wizard of PRD 6.2, in order. */
const STEPS: StepDefinition[] = [
  {
    key: 'profile',
    title: 'School profile',
    link: '/app/settings',
    required: true,
  },
  {
    key: 'session',
    title: 'Academic session',
    link: '/app/academics/sessions',
    required: true,
  },
  // The curriculum template comes first: it adds the classes (with their
  // subjects) that the next step gives sections.
  {
    key: 'curriculum',
    title: 'Classes and subjects',
    link: '/app/academics/curriculum',
    required: true,
  },
  {
    key: 'classes',
    title: 'Sections',
    link: '/app/academics/classes',
    required: true,
  },
  {
    key: 'grading',
    title: 'Grading system',
    link: '/app/exams/grading',
    required: false,
  },
  {
    key: 'fees',
    title: 'Fee heads',
    link: '/app/fees/setup',
    required: false,
    module: PLAN_MODULES.FEES,
  },
  {
    key: 'staff',
    title: 'Add and invite staff',
    link: '/app/staff',
    required: false,
  },
];

const ONE = { page: 1, limit: 1 };

const total = async (page: Promise<Paginated<unknown>>) =>
  (await page).meta.total;

/**
 * The setup checklist (PRD 6.2): each step is computed from the school's
 * real data, so it stays right however the data got there (wizard, import,
 * template, API). `complete`/`skip` set `organizations.onboarding_completed_at`,
 * which the frontend's onboarding gate reads from `GET /auth/me`.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly settings: SettingsService,
    private readonly academicYears: AcademicYearService,
    private readonly classes: ClassService,
    private readonly sections: SectionService,
    private readonly classSubjects: ClassSubjectService,
    private readonly employees: EmployeeService,
    private readonly members: OrgUserService,
    private readonly organizations: OrganizationService,
    private readonly grading: GradingService,
    private readonly fees: FeeSetupService,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  async checklist(): Promise<OnboardingChecklist> {
    const { modules } = await this.entitlements.get(this.ds.orgId);
    const available = new Set(
      STEPS.filter((s) => !s.module || modules.has(s.module)).map((s) => s.key),
    );
    const done = await this.doneSteps(available);
    const steps = STEPS.map(({ module: _module, ...s }) => ({
      ...s,
      available: available.has(s.key),
      done: done.has(s.key),
    }));
    const completedAt = await this.organizations.getOnboardingCompletedAt(
      this.ds.orgId,
    );
    return {
      steps,
      percentage: Math.round((done.size / available.size) * 100),
      canComplete: steps.every((s) => !s.available || !s.required || s.done),
      completedAt,
    };
  }

  /**
   * How far setup has got, for staff waiting on it (`/setting-up`): each
   * available step's key, whether it is required and done, and when setup
   * ended. Nothing about the school's data beyond that.
   */
  async progress(): Promise<OnboardingProgress> {
    const { steps, percentage, completedAt } = await this.checklist();
    return {
      steps: steps
        .filter((s) => s.available)
        .map(({ key, required, done }) => ({ key, required, done })),
      percentage,
      completedAt,
    };
  }

  /** Finishes onboarding; every required step must be done. */
  async complete(): Promise<OnboardingChecklist> {
    const checklist = await this.checklist();
    const missing = checklist.steps
      .filter((s) => s.available && s.required && !s.done)
      .map((s) => s.key);
    if (missing.length) {
      throw new ConflictException({
        message: 'Finish the required setup steps first',
        code: 'ONBOARDING_INCOMPLETE',
        missing,
      });
    }
    await this.finish(AUDIT_ACTIONS.ONBOARDING_COMPLETED, checklist);
    return this.checklist();
  }

  /** Leaves the wizard now; the checklist stays available. */
  async skip(): Promise<OnboardingChecklist> {
    await this.finish(AUDIT_ACTIONS.ONBOARDING_SKIPPED, await this.checklist());
    return this.checklist();
  }

  /**
   * Audit row first, on the tenant transaction; the flag (root connection)
   * is written inside it, so a failed flag write rolls the row back.
   */
  private async finish(
    action:
      | typeof AUDIT_ACTIONS.ONBOARDING_COMPLETED
      | typeof AUDIT_ACTIONS.ONBOARDING_SKIPPED,
    checklist: OnboardingChecklist,
  ): Promise<void> {
    if (checklist.completedAt) return;
    await this.ds.runInTransaction(async () => {
      await this.audit.record({
        action,
        entityType: 'organization',
        entityId: this.ds.orgId,
        after: { percentage: checklist.percentage },
      });
      await this.organizations.setOnboardingCompleted(
        this.ds.orgId,
        new Date(),
      );
    });
  }

  /** Done steps among `available` (unavailable ones are never counted). */
  private async doneSteps(
    available: Set<OnboardingStepKey>,
  ): Promise<Set<OnboardingStepKey>> {
    const done = new Set<OnboardingStepKey>();
    const profile = await this.settings.getSection('profile');
    if (
      (profile.address.line1 || profile.address.district) &&
      (profile.phone || profile.email)
    ) {
      done.add('profile');
    }

    const current = await this.academicYears.findCurrent();
    if (current) done.add('session');

    // Sections belong to a session: count the current one's.
    const classCount = await total(this.classes.findFiltered(ONE));
    const sectionCount = current
      ? await this.sections.countInYear(current.id)
      : 0;
    if (classCount > 0 && sectionCount > 0) done.add('classes');

    if (
      current &&
      (await total(
        this.classSubjects.findFiltered({ ...ONE, academicYearId: current.id }),
      )) > 0
    ) {
      done.add('curriculum');
    }

    const [employeeCount, memberCount] = await Promise.all([
      total(this.employees.findFiltered(ONE)),
      this.members.countMembers(),
    ]);
    // Anyone besides the owner: an employee record or an invited member.
    if (employeeCount > 0 || memberCount > 1) done.add('staff');

    if ((await this.grading.findAll()).length > 0) done.add('grading');
    if (available.has('fees') && (await this.fees.listHeads()).length > 0) {
      done.add('fees');
    }
    return done;
  }
}
