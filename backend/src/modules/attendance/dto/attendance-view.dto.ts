import { ApiProperty } from '@nestjs/swagger';
import { CorrectionSource, CountsAs } from '../enums/attendance.enum';

/** A status as the API shows it: the system ones plus the school's own. */
export class AttendanceStatusDto {
  code: string;
  labelEn: string;
  labelBn: string;
  @ApiProperty({ enum: CountsAs, enumName: 'CountsAs' })
  countsAs: CountsAs;
  /** Shown in the monthly register grid, e.g. `P`. */
  symbol: string;
  sortOrder: number;
  isSystem: boolean;
  isActive: boolean;
  /** Set on custom statuses only. */
  id?: string;
}

/** Why no attendance is taken on a day. */
export class DayOffDto {
  @ApiProperty({ enum: ['holiday', 'weekend'] })
  reason: 'holiday' | 'weekend';
  name: string;
}

export class RosterEntryDto {
  enrollmentId: string;
  studentId: string;
  admissionNumber: string;
  name: string;
  nameBn: string | null;
  rollNo: string | null;
  status: string;
  remark: string | null;
  /** On approved leave that day. */
  onLeave: boolean;
  /** Has a saved record (false: the default is shown). */
  recorded: boolean;
  /** Still enrolled in the section (false: left after the register). */
  active: boolean;
}

/** Students per `countsAs` bucket, plus the total. */
export class CountSummaryDto implements Record<CountsAs, number> {
  present: number;
  absent: number;
  late: number;
  leave: number;
  half_day: number;
  total: number;
}

export class RosterSectionDto {
  id: string;
  name: string;
  classId: string;
  className: string;
}

export class RosterRegisterDto {
  id: string;
  takenBy: string | null;
  submittedAt: Date;
  updatedAt: Date;
}

/** One section's register for a day (and period). */
export class RosterViewDto {
  section: RosterSectionDto;
  date: string;
  periodId: string | null;
  dayOff: DayOffDto | null;
  /** Past the lock window: saving needs `attendance:edit_locked`. */
  locked: boolean;
  /** Not taken yet (null) or when it was. */
  register: RosterRegisterDto | null;
  students: RosterEntryDto[];
  summary: CountSummaryDto;
}

export class SubmissionStatusRowDto {
  sectionId: string;
  sectionName: string;
  classId: string;
  className: string;
  @ApiProperty({ enum: ['submitted', 'pending', 'holiday'] })
  status: 'submitted' | 'pending' | 'holiday';
  holiday: string | null;
  registers: number;
  submittedAt: Date | null;
  takenBy: string | null;
}

export class SubmissionTotalsDto {
  sections: number;
  submitted: number;
  pending: number;
  holiday: number;
}

/** A period to take attendance in (period mode). */
export class AttendancePeriodDto {
  id: string;
  name: string;
  startTime: string | null;
  endTime: string | null;
}

/** Which sections have taken the day's attendance. */
export class SubmissionStatusDto {
  date: string;
  academicYearId: string | null;
  /** `day` or `period` (then registers are per period). */
  @ApiProperty({ enum: ['day', 'period'] })
  mode: 'day' | 'period';
  /** The active periods, in order (empty in day mode). */
  periods: AttendancePeriodDto[];
  weekend: boolean;
  rows: SubmissionStatusRowDto[];
  totals: SubmissionTotalsDto;
}

/** One change to a recorded status: who, when and why. */
export class AttendanceCorrectionDto {
  id: string;
  enrollmentId: string | null;
  studentName: string | null;
  oldStatus: string;
  newStatus: string;
  reason: string;
  @ApiProperty({ enum: CorrectionSource, enumName: 'CorrectionSource' })
  source: CorrectionSource;
  changedBy: string | null;
  changedAt: Date;
}
