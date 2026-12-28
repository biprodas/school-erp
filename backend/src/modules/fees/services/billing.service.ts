import {
  BillingPreviewClassDto,
  BillingPreviewDto,
  BillingPreviewTotalsDto,
} from '../dto/invoice-view.dto';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { QUEUES } from '~/shared/queue';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { AcademicYear } from '~/modules/academic-years/entities/academic-year.entity';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import type { StudentEnrollment } from '~/modules/enrollments/entities/student-enrollment.entity';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import type { Job } from '~/modules/jobs/entities/job.entity';
import { JobService } from '~/modules/jobs/services/job.service';
import { NumberingService } from '~/modules/numbering/numbering.service';
import { patternScope } from '~/modules/numbering/numbering-pattern';
import { SectionService } from '~/modules/sections/section.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { bankReference } from '../domain/bank-reference';
import {
  billsIn,
  discountsFor,
  dueDateFor,
  type DiscountRule,
} from '../domain/fee-math';
import { GenerateInvoicesDto } from '../dto/invoice.dto';
import type { BillingRun } from '../entities/billing-run.entity';
import type { StudentDiscount } from '../entities/discount.entity';
import type {
  FeeStructure,
  FeeStructureItem,
} from '../entities/fee-structure.entity';
import type { Invoice } from '../entities/invoice.entity';
import { InvoiceKind, InvoiceLineKind, InvoiceStatus } from '../enums/fee.enum';
import {
  BillingRunRepository,
  InvoiceLineRepository,
  InvoiceRepository,
} from '../repositories/fee.repositories';
import { FeeSetupService } from './fee-setup.service';
import { InvoiceTotalsService } from './invoice-totals.service';
import { StudentDiscountService } from './student-discount.service';

export const BILLING_JOB = 'invoices-generate';

export interface BillingJobData {
  period: string;
  classIds: string[];
  automatic: boolean;
}

export interface BillingSummary {
  billingRunId: string;
  period: string;
  students: number;
  invoicesCreated: number;
  linesCreated: number;
}

/** How specific a structure is: group and shift > one of them > neither. */
const specificity = (s: FeeStructure) =>
  (s.subjectGroupId ? 2 : 0) + (s.shiftId ? 1 : 0);

/**
 * Invoice generation (PRD 6.10, workflow 7.3 step 2): for every active
 * student of the current session, the fee structure items that bill in the
 * period, with approved discounts, on one invoice per student and period.
 * Idempotent: a student's head is billed once per period (a unique line
 * key), so re-running adds only what is new (a structure added later).
 */
@Injectable()
export class BillingService {
  constructor(
    private readonly invoiceRepo: InvoiceRepository,
    private readonly lineRepo: InvoiceLineRepository,
    private readonly runRepo: BillingRunRepository,
    private readonly setup: FeeSetupService,
    private readonly discounts: StudentDiscountService,
    private readonly totals: InvoiceTotalsService,
    private readonly academicYears: AcademicYearService,
    private readonly enrollments: EnrollmentService,
    private readonly sections: SectionService,
    private readonly numbering: NumberingService,
    private readonly settings: SettingsService,
    private readonly jobs: JobService,
    private readonly audit: AuditService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /** `POST /invoices/generate`: a job; poll `GET /jobs/:id`. */
  async start(dto: GenerateInvoicesDto): Promise<Job> {
    const period = dto.period ?? (await this.settings.today()).slice(0, 7);
    await this.sessionFor(period);
    return this.jobs.start<BillingJobData>({
      type: 'fees.generate',
      queue: QUEUES.billing,
      name: BILLING_JOB,
      data: { period, classIds: dto.classIds ?? [], automatic: false },
      options: { attempts: 1 },
    });
  }

  runs(): Promise<BillingRun[]> {
    return this.runRepo.find({ order: { createdAt: 'DESC' }, take: 50 });
  }

  /** Whether the billing-day scheduler already billed the period. */
  async autoRunExists(period: string): Promise<boolean> {
    return !!(await this.runRepo.findOne({
      where: { period, automatic: true },
    }));
  }

  /** The job's work; one transaction per student, so progress sticks. */
  async generate(
    data: BillingJobData,
    progress: (percent: number) => Promise<void> = () => Promise.resolve(),
  ): Promise<BillingSummary> {
    const { period, automatic } = data;
    const plan = await this.plan(period, data.classIds);
    const run = await this.runRepo.saveNew({
      period,
      automatic,
      classIds: data.classIds,
      startedBy: this.context.current().userId,
      invoicesCreated: 0,
      linesCreated: 0,
      finishedAt: null,
    });
    const { dueDay } = await this.settings.getSection('fees');

    let invoicesCreated = 0;
    let linesCreated = 0;
    for (const [
      index,
      { enrollment, items, discounts },
    ] of plan.students.entries()) {
      if (items.length) {
        const made = await this.ds.runInTransaction(() =>
          this.billStudent(enrollment, period, items, discounts, dueDay),
        );
        invoicesCreated += made.invoiceCreated ? 1 : 0;
        linesCreated += made.lines;
      }
      if (index % 25 === 24) {
        await progress(((index + 1) / plan.students.length) * 95);
      }
    }

    await this.runRepo.updateById(run.id, {
      invoicesCreated,
      linesCreated,
      finishedAt: new Date(),
    });
    await this.audit.record({
      action: AUDIT_ACTIONS.INVOICES_GENERATED,
      entityType: 'billing_run',
      entityId: run.id,
      after: { period, automatic, invoicesCreated, linesCreated },
    });
    return {
      billingRunId: run.id,
      period,
      students: plan.students.length,
      invoicesCreated,
      linesCreated,
    };
  }

  /**
   * What a run for the period would bill, written nowhere: per class, the
   * students, the new lines (heads already billed are skipped, as the run
   * skips them) and their amounts after approved discounts.
   */
  async preview(dto: GenerateInvoicesDto): Promise<BillingPreviewDto> {
    const period = dto.period ?? (await this.settings.today()).slice(0, 7);
    const plan = await this.plan(period, dto.classIds ?? []);
    const studentIds = [
      ...new Set(plan.students.map((s) => s.enrollment.studentId)),
    ];
    const billed = new Set(
      studentIds.length
        ? (
            await this.lineRepo.find({
              where: {
                studentId: In(studentIds),
                period,
                kind: InvoiceLineKind.FEE,
                cancelled: false,
              },
              select: { id: true, studentId: true, feeHeadId: true },
            })
          ).map((l) => `${l.studentId}:${l.feeHeadId}`)
        : [],
    );
    const empty = (): BillingPreviewTotalsDto => ({
      students: 0,
      studentsToBill: 0,
      lines: 0,
      amount: 0,
      discount: 0,
      net: 0,
    });
    const byClass = new Map<string, BillingPreviewClassDto>();
    for (const { enrollment: e, items, discounts } of plan.students) {
      if (!items.length) continue;
      const row =
        byClass.get(e.classId) ??
        Object.assign(empty(), {
          classId: e.classId,
          className: plan.classNames.get(e.classId) ?? '',
        });
      byClass.set(e.classId, row);
      row.students++;
      const fresh = items.filter(
        ({ item }) => !billed.has(`${e.studentId}:${item.feeHeadId}`),
      );
      if (!fresh.length) continue;
      row.studentsToBill++;
      for (const { item } of fresh) {
        const line = priced(item, discounts);
        row.lines++;
        row.amount += line.amount;
        row.discount += line.discount;
        row.net += line.net;
      }
    }
    const classes = [...byClass.values()].sort(
      (a, b) =>
        (plan.classOrder.get(a.classId) ?? 0) -
          (plan.classOrder.get(b.classId) ?? 0) ||
        a.className.localeCompare(b.className),
    );
    const totals = empty();
    for (const c of classes) {
      for (const key of Object.keys(
        totals,
      ) as (keyof BillingPreviewTotalsDto)[]) {
        totals[key] += c[key];
      }
    }
    return { period, academicYearId: plan.year.id, classes, totals };
  }

  /**
   * The run's inputs: the current session (which must contain the
   * period), the structures in effect, and each active student of their
   * classes with the items that bill in the period and their approved
   * discounts.
   */
  private async plan(period: string, classIdList: string[]) {
    const classIds = classIdList.length ? classIdList : null;
    const year = await this.sessionFor(period);
    const structures = (
      await this.setup.structuresFor(year.id, classIds)
    ).filter(
      (s) =>
        s.effectiveFrom <= `${period}-31` &&
        (!s.effectiveTo || s.effectiveTo >= `${period}-01`),
    );
    const classNames = new Map<string, string>();
    const classOrder = new Map<string, number>();
    for (const s of structures) {
      if (s.schoolClass) {
        classNames.set(s.classId, s.schoolClass.name);
        classOrder.set(s.classId, s.schoolClass.level ?? 0);
      }
    }
    const takers: StudentEnrollment[] = [];
    for (const classId of new Set(structures.map((s) => s.classId))) {
      takers.push(
        ...(await this.enrollments.findActiveInClass(year.id, classId)),
      );
    }
    const shiftOf = new Map(
      (await this.sections.findInYear(year.id)).map((s) => [s.id, s.shiftId]),
    );
    const discountsByStudent = groupBy(
      await this.discounts.approvedFor(
        [...new Set(takers.map((e) => e.studentId))],
        period,
      ),
      (d) => d.studentId,
    );
    const session = {
      startPeriod: year.startDate!.slice(0, 7),
      endPeriod: year.endDate!.slice(0, 7),
    };
    return {
      year,
      classNames,
      classOrder,
      students: takers.map((enrollment) => ({
        enrollment,
        items: itemsFor(
          enrollment,
          shiftOf.get(enrollment.sectionId) ?? null,
          structures,
        ).filter(
          ({ item }) =>
            item.feeHead!.isActive &&
            billsIn(item.feeHead!.frequency, item.months, period, session),
        ),
        discounts: discountsByStudent.get(enrollment.studentId) ?? [],
      })),
    };
  }

  /** A new invoice number and bank reference (inside the caller's transaction). */
  async numbers(): Promise<{ number: string; bankReference: string }> {
    const { invoice } = await this.settings.getSection('numbering');
    return {
      number: await this.numbering.nextFormatted(
        'invoice',
        invoice,
        patternScope(invoice),
      ),
      bankReference: bankReference(await this.numbering.next('bank_reference')),
    };
  }

  private async billStudent(
    e: StudentEnrollment,
    period: string,
    items: { item: FeeStructureItem }[],
    discounts: StudentDiscount[],
    defaultDueDay: number,
  ): Promise<{ invoiceCreated: boolean; lines: number }> {
    const billed = new Set(
      (
        await this.lineRepo.find({
          where: {
            studentId: e.studentId,
            period,
            kind: InvoiceLineKind.FEE,
            cancelled: false,
            feeHeadId: In(items.map((i) => i.item.feeHeadId)),
          },
          select: { id: true, feeHeadId: true },
        })
      ).map((l) => l.feeHeadId),
    );
    const fresh = items.filter((i) => !billed.has(i.item.feeHeadId));
    if (!fresh.length) return { invoiceCreated: false, lines: 0 };

    let invoice: Invoice | null = await this.invoiceRepo.findOne({
      where: {
        enrollmentId: e.id,
        period,
        kind: InvoiceKind.GENERATED,
        status: In([
          InvoiceStatus.OPEN,
          InvoiceStatus.PARTIALLY_PAID,
          InvoiceStatus.PAID,
        ]),
      },
    });
    const created = !invoice;
    if (!invoice) {
      const dueDay = Math.min(
        ...fresh.map((i) => i.item.dueDay ?? defaultDueDay),
      );
      invoice = await this.invoiceRepo.saveNew({
        ...(await this.numbers()),
        kind: InvoiceKind.GENERATED,
        studentId: e.studentId,
        enrollmentId: e.id,
        period,
        issueDate: await this.settings.today(),
        dueDate: dueDateFor(period, dueDay),
        status: InvoiceStatus.OPEN,
        note: null,
        createdBy: this.context.current().userId,
        cancelledAt: null,
        cancelledBy: null,
        cancelReason: null,
      });
    }
    await this.lineRepo.insertMany(
      fresh.map(({ item }) => {
        const line = priced(item, discounts);
        return {
          invoiceId: invoice.id,
          studentId: e.studentId,
          kind: InvoiceLineKind.FEE,
          feeHeadId: item.feeHeadId,
          lateFineRuleId: null,
          period,
          description: item.feeHead!.name,
          amount: line.amount,
          discount: line.discount,
          discounts: line.parts.map((p) => ({
            discountTypeId: p.id,
            amount: p.amount,
          })),
          net: line.net,
        };
      }),
    );
    await this.totals.refresh([invoice.id]);
    return { invoiceCreated: created, lines: fresh.length };
  }

  /** The current session, which must contain the period. */
  private async sessionFor(period: string): Promise<AcademicYear> {
    const year = await this.academicYears.findCurrent();
    if (
      !year?.startDate ||
      !year.endDate ||
      period < year.startDate.slice(0, 7) ||
      period > year.endDate.slice(0, 7)
    ) {
      throw new BadRequestException({
        message: 'The period must fall in the current session',
        code: 'PERIOD_OUTSIDE_SESSION',
      });
    }
    return year;
  }
}

/** For each head, the item of the most specific structure that fits. */
function itemsFor(
  e: StudentEnrollment,
  shiftId: string | null,
  structures: FeeStructure[],
): { item: FeeStructureItem }[] {
  const fitting = structures
    .filter(
      (s) =>
        s.classId === e.classId &&
        (!s.subjectGroupId || s.subjectGroupId === e.subjectGroupId) &&
        (!s.shiftId || s.shiftId === shiftId),
    )
    .sort((a, b) => specificity(b) - specificity(a));
  const byHead = new Map<string, FeeStructureItem>();
  for (const s of fitting) {
    for (const item of s.items ?? []) {
      if (!byHead.has(item.feeHeadId)) byHead.set(item.feeHeadId, item);
    }
  }
  return [...byHead.values()].map((item) => ({ item }));
}

function groupBy<T>(rows: T[], key: (t: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) ?? []), r]);
  return map;
}

/** A structure item's amount with the student's approved discounts. */
function priced(item: FeeStructureItem, discounts: StudentDiscount[]) {
  const rules: DiscountRule[] = discounts
    .filter(
      (d) =>
        d.discountType!.isActive &&
        (!d.discountType!.appliesToHeadIds.length ||
          d.discountType!.appliesToHeadIds.includes(item.feeHeadId)),
    )
    .map((d) => ({
      id: d.discountTypeId,
      kind: d.discountType!.kind,
      value: d.valueOverride ?? d.discountType!.value,
    }));
  const discount = discountsFor(item.amount, rules);
  return {
    amount: item.amount,
    discount: discount.total,
    parts: discount.parts,
    net: item.amount - discount.total,
  };
}
