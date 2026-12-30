import { StudentEnrollment } from '~/modules/enrollments/entities/student-enrollment.entity';
import { StudentGuardian } from '~/modules/guardians/entities/student-guardian.entity';
import { StudentDetailDto } from '~/modules/students/dto/student-detail.dto';
import { StudentStatusHistory } from '~/modules/students/entities/student-status-history.entity';

/** How many records a part holds, for a tab's badge. */
export class OverviewCountDto {
  count: number;
}

/**
 * Whether a medical record exists. The record itself is read from
 * `GET /students/:id/medical-record`, which audits the read, so opening a
 * profile doesn't count as viewing health data.
 */
export class OverviewMedicalDto {
  recorded: boolean;
}

/** Attendance in the current session so far. */
export class OverviewAttendanceDto {
  /** First and last day counted (`YYYY-MM-DD`). */
  from: string;
  to: string;
  /** Days with a record (taken registers). */
  days: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
  halfDay: number;
  /** Null before the first register. */
  percentage: number | null;
}

/** A published result of one of the student's enrollments. */
export class OverviewResultDto {
  id: string;
  enrollmentId: string;
  resultDefinitionId: string;
  name: string;
  percentage: number;
  gpa: number | null;
  grade: string;
  passed: boolean;
  positionClass: number | null;
  positionSection: number | null;
  publishedAt: Date | null;
}

/**
 * `GET /students/:id/overview`, the student 360 (PRD 6.6). Each part
 * other than the profile and enrollments is null when the caller lacks
 * its permission.
 */
export class StudentOverviewDto {
  profile: StudentDetailDto;
  /** The current session's enrollment, else the active one. */
  currentEnrollment: StudentEnrollment | null;
  /** Newest session first. */
  enrollments: StudentEnrollment[];
  statusHistory: StudentStatusHistory[];
  guardians: StudentGuardian[] | null;
  medical: OverviewMedicalDto | null;
  documents: OverviewCountDto | null;
  notes: OverviewCountDto | null;
  attendance: OverviewAttendanceDto | null;
  results: OverviewResultDto[] | null;
}
