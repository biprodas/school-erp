import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DownloadLinkDto } from '~/common/dto/download-link.dto';
import { Paginated } from '~/common/dto/paginated.dto';
import type { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import type { StudentLeaveRequest } from '~/modules/attendance/entities/student-leave-request.entity';
import { StudentLeaveStatus } from '~/modules/attendance/enums/attendance.enum';
import type { IncomingFile } from '~/modules/files/file.service';
import { AttendanceReportService } from '~/modules/attendance/services/attendance-report.service';
import { StudentLeaveService } from '~/modules/attendance/services/student-leave.service';
import { monthRange } from '~/modules/attendance/services/attendance-math';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { ExamService } from '~/modules/exams/services/exam.service';
import type { ResultRowDto } from '~/modules/exams/dto/result-view.dto';
import { ResultService } from '~/modules/exams/services/result.service';
import { FeeReportService } from '~/modules/fees/services/fee-report.service';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import { InvoiceService } from '~/modules/fees/services/invoice.service';
import { PaymentService } from '~/modules/fees/services/payment.service';
import {
  appliesToClass,
  HolidayService,
} from '~/modules/holidays/holiday.service';
import { NoticeService } from '~/modules/notices/services/notice.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import type { PortalAttendanceDto } from '../dto/portal-attendance.dto';
import type { PortalFeesDto } from '../dto/portal-fees.dto';
import {
  type PortalLeaveRequestDto,
  toPortalLeave,
} from '../dto/portal-leave.dto';
import type { PortalResultsDto } from '../dto/portal-result.dto';
import { PortalLeaveDto } from '../dto/portal.dto';
import { PortalAccessService } from './portal-access.service';

/**
 * The guardian and student portal (PRD 6.14) over the staff modules,
 * always for one of the user's own children (`PortalAccessService`).
 * Results honour `fees.blockResultsOnDues`.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly access: PortalAccessService,
    private readonly attendanceReports: AttendanceReportService,
    private readonly leaveService: StudentLeaveService,
    private readonly exams: ExamService,
    private readonly resultService: ResultService,
    private readonly invoices: InvoiceService,
    private readonly paymentService: PaymentService,
    private readonly feeReports: FeeReportService,
    private readonly notices: NoticeService,
    private readonly settings: SettingsService,
    private readonly enrollments: EnrollmentService,
    private readonly holidays: HolidayService,
  ) {}

  /** Today's attendance, the session so far, upcoming exams, dues, notices. */
  async dashboard(studentId: string, userId: string) {
    const child = await this.access.child(studentId);
    const today = await this.settings.today();
    const e = child.enrollment;
    const todayStatus = e
      ? ((await this.attendanceReports.enrollmentDays(e.id, today, today))
          .days[0] ?? null)
      : null;
    const statement = await this.invoices.statement(studentId);
    const nextDue = statement.invoices
      .filter((i) => i.status !== InvoiceStatus.CANCELLED && i.outstanding > 0)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    return {
      child,
      attendance: {
        today: todayStatus,
        session: e
          ? await this.attendanceReports.enrollmentSummary(e.id)
          : null,
      },
      upcomingExams: e
        ? (
            await this.exams.upcomingForClass(
              e.academicYearId,
              e.classId,
              today,
            )
          ).map((x) => ({
            id: x.id,
            name: x.name,
            startDate: x.startDate,
            endDate: x.endDate,
          }))
        : [],
      dues: {
        outstanding: statement.outstanding,
        nextDueDate: nextDue?.dueDate ?? null,
        nextDueAmount: nextDue?.outstanding ?? 0,
      },
      notices: (await this.notices.feed(userId, { page: 1, limit: 5 })).items,
    };
  }

  /** A month of day statuses with its holidays, and the session so far. */
  async attendance(
    studentId: string,
    month?: string,
  ): Promise<PortalAttendanceDto> {
    const { enrollment } = await this.access.enrollmentOf(studentId);
    const { from, to } = monthRange(
      month ?? (await this.settings.today()).slice(0, 7),
    );
    const days = await this.attendanceReports.enrollmentDays(
      enrollment.id,
      from,
      to,
    );
    return {
      ...days,
      holidays: (await this.holidays.findBetween(from, to))
        .filter((h) => appliesToClass(h, enrollment.classId))
        .map(({ name, nameBn, dateFrom, dateTo }) => ({
          name,
          nameBn,
          dateFrom,
          dateTo,
        })),
      session: await this.attendanceReports.enrollmentSummary(enrollment.id),
    };
  }

  /** Published results, unless dues hold them back. */
  async results(studentId: string): Promise<PortalResultsDto> {
    await this.access.child(studentId);
    if (await this.heldForDues(studentId)) {
      return { blocked: true, reason: 'RESULTS_HELD_FOR_DUES', results: [] };
    }
    const history = new Map(
      (await this.enrollments.findForStudent(studentId)).map((e) => [e.id, e]),
    );
    const published = await this.resultService.publishedFor([
      ...history.keys(),
    ]);
    return {
      blocked: false,
      reason: null,
      results: published
        .map((r) => ({
          id: r.id,
          name: r.name,
          sessionName: history.get(r.enrollmentId)?.academicYear?.name ?? '',
          className: history.get(r.enrollmentId)?.schoolClass?.name ?? '',
          percentage: r.percentage,
          gpa: r.gpa,
          grade: r.grade,
          passed: r.passed,
          publishedAt: r.publishedAt!,
        }))
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()),
    };
  }

  /**
   * One result with its subjects. Positions and remarks show only when the
   * school prints them on report cards.
   */
  async result(studentId: string, resultId: string): Promise<ResultRowDto> {
    await this.assertResultOf(studentId, resultId);
    const { showPosition, showRemarks } = (
      await this.settings.getSection('results')
    ).reportCard;
    const row = await this.resultService.row(resultId, null);
    return {
      ...row,
      ...(!showPosition && { positionClass: null, positionSection: null }),
      ...(!showRemarks && { remarks: null }),
    };
  }

  async reportCard(studentId: string, resultId: string) {
    await this.assertResultOf(studentId, resultId);
    return this.resultService.reportCardUrl(resultId, null);
  }

  /** The child's bills and payments, without what is only for staff. */
  async fees(studentId: string): Promise<PortalFeesDto> {
    await this.access.child(studentId);
    const statement = await this.invoices.statement(studentId);
    const today = await this.settings.today();
    const live = statement.invoices.filter(
      (i) => i.status !== InvoiceStatus.CANCELLED,
    );
    return {
      outstanding: statement.outstanding,
      overdue: live
        .filter((i) => i.dueDate < today)
        .reduce((sum, i) => sum + i.outstanding, 0),
      invoices: live.map((i) => ({
        id: i.id,
        number: i.number,
        period: i.period,
        dueDate: i.dueDate,
        status: i.status,
        netTotal: i.netTotal,
        adjustedTotal: i.adjustedTotal,
        paid: i.allocatedTotal - i.refundedTotal,
        outstanding: i.outstanding,
        lines: (i.lines ?? []).map((l) => ({
          id: l.id,
          description: l.description,
          amount: l.amount,
          discount: l.discount,
        })),
      })),
      payments: statement.payments,
    };
  }

  /** Payments of all the user's children here (one guardian payment can cover several). */
  async payments() {
    const ids = (await this.access.children()).map((c) => c.studentId);
    return this.paymentService.paymentsForStudents(ids);
  }

  async receiptPdf(receiptId: string, paper: '80mm' | 'A4') {
    const ids = (await this.access.children()).map((c) => c.studentId);
    if (!(await this.paymentService.receiptCovers(receiptId, ids))) {
      throw new NotFoundException(`Receipt "${receiptId}" not found`);
    }
    return this.paymentService.startReceiptPdf(receiptId, paper);
  }

  async applyLeave(
    studentId: string,
    dto: PortalLeaveDto,
  ): Promise<PortalLeaveRequestDto> {
    const { enrollment } = await this.access.enrollmentOf(studentId);
    return toPortalLeave(
      await this.leaveService.create({
        enrollmentId: enrollment.id,
        fromDate: dto.fromDate,
        toDate: dto.toDate,
        reason: dto.reason,
      }),
    );
  }

  async leaves(
    studentId: string,
    page: PaginationQueryDto,
  ): Promise<Paginated<PortalLeaveRequestDto>> {
    await this.access.child(studentId);
    const { items, meta } = await this.leaveService.findFiltered(
      { ...page, studentId },
      null,
    );
    return new Paginated(items.map(toPortalLeave), meta.total, meta);
  }

  /** Adds or replaces the file of a request nobody has decided yet. */
  async attachToLeave(
    studentId: string,
    leaveId: string,
    file: IncomingFile,
  ): Promise<PortalLeaveRequestDto> {
    const leave = await this.leaveOf(studentId, leaveId);
    if (leave.status !== StudentLeaveStatus.PENDING) {
      throw new ConflictException({
        message: `The request is ${leave.status}, not pending`,
        code: 'LEAVE_NOT_PENDING',
      });
    }
    return toPortalLeave(await this.leaveService.attach(leaveId, file, null));
  }

  async leaveAttachment(
    studentId: string,
    leaveId: string,
  ): Promise<DownloadLinkDto> {
    await this.leaveOf(studentId, leaveId);
    return this.leaveService.attachmentUrl(leaveId, null);
  }

  /** Withdraws a request nobody has decided yet. */
  async cancelLeave(
    studentId: string,
    leaveId: string,
  ): Promise<PortalLeaveRequestDto> {
    await this.leaveOf(studentId, leaveId);
    return toPortalLeave(await this.leaveService.cancel(leaveId, null));
  }

  /** A request of this child; 404 for any other. */
  private async leaveOf(
    studentId: string,
    leaveId: string,
  ): Promise<StudentLeaveRequest> {
    await this.access.child(studentId);
    const leave = await this.leaveService.findById(leaveId);
    if (leave.studentId !== studentId) {
      throw new NotFoundException(`Leave request "${leaveId}" not found`);
    }
    return leave;
  }

  private async heldForDues(studentId: string): Promise<boolean> {
    if (!(await this.settings.getSection('fees')).blockResultsOnDues)
      return false;
    return (await this.feeReports.hasDues([studentId])).has(studentId);
  }

  /** Every enrollment of the child, past sessions included. */
  private async enrollmentIdsOf(studentId: string): Promise<string[]> {
    return (await this.enrollments.findForStudent(studentId)).map((e) => e.id);
  }

  private async assertResultOf(studentId: string, resultId: string) {
    await this.access.child(studentId);
    const published = await this.resultService.publishedFor(
      await this.enrollmentIdsOf(studentId),
    );
    if (!published.some((r) => r.id === resultId)) {
      throw new NotFoundException(`Result "${resultId}" not found`);
    }
    if (await this.heldForDues(studentId)) {
      throw new ForbiddenException({
        message: 'Results are held until the dues are cleared',
        code: 'RESULTS_HELD_FOR_DUES',
      });
    }
  }
}
