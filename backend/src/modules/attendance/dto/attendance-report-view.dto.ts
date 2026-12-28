import { ApiProperty } from '@nestjs/swagger';
import { CountsAs } from '../enums/attendance.enum';

/** Days by kind over taken registers, and the attendance percentage. */
export class AttendanceTallyDto {
  /** Days with a record (taken registers). */
  days: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
  halfDay: number;
  /** Null when there are no days to count. */
  percentage: number | null;
}

/** One student in a student list (defaulters, late-comers). */
export class StudentAttendanceRowDto extends AttendanceTallyDto {
  enrollmentId: string;
  studentId: string;
  admissionNumber: string;
  name: string;
  nameBn: string | null;
  rollNo: string | null;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
}

export class DailySectionRowDto extends AttendanceTallyDto {
  sectionId: string;
  sectionName: string;
  /** Active enrollments now. */
  enrolled: number;
  submitted: boolean;
  holiday: string | null;
}

export class DailyClassRowDto extends AttendanceTallyDto {
  classId: string;
  className: string;
  enrolled: number;
  /** Sections whose register is in. */
  submitted: number;
  sections: DailySectionRowDto[];
}

export class DailySchoolDto extends AttendanceTallyDto {
  enrolled: number;
  sections: number;
  /** Sections whose register is in. */
  submitted: number;
}

/** A day's attendance by class and section. */
export class DailySummaryDto {
  date: string;
  academicYearId: string;
  weekend: boolean;
  classes: DailyClassRowDto[];
  school: DailySchoolDto;
}

export class MonthlySectionDto {
  id: string;
  name: string;
  className: string;
  session: string;
}

export class MonthlyDayDto {
  date: string;
  day: number;
  weekday: string;
  /** No school that day. */
  @ApiProperty({ enum: ['holiday', 'weekend'], nullable: true })
  off: 'holiday' | 'weekend' | null;
  offName: string | null;
  taken: boolean;
  /** Students attending that day (present, late, half-day). */
  attended: number;
}

export class MonthlyStudentDto extends AttendanceTallyDto {
  enrollmentId: string;
  rollNo: string | null;
  name: string;
  nameBn: string | null;
  admissionNumber: string;
  /** One symbol per day (`''` = no record). */
  cells: string[];
}

export class RegisterLegendDto {
  symbol: string;
  label: string;
  labelBn: string;
  @ApiProperty({ enum: CountsAs, enumName: 'CountsAs' })
  countsAs: CountsAs;
}

/** A section's month as the register grid (also the PDF's data). */
export class MonthlyRegisterDto {
  section: MonthlySectionDto;
  /** `YYYY-MM`. */
  month: string;
  days: MonthlyDayDto[];
  students: MonthlyStudentDto[];
  legend: RegisterLegendDto[];
}

/** The range a student list covers. */
export class AttendanceRangeDto {
  academicYearId: string;
  from: string;
  to: string;
}

/** Students below `threshold` percent, lowest first. */
export class DefaultersDto extends AttendanceRangeDto {
  threshold: number;
  rows: StudentAttendanceRowDto[];
}

/** Students late at least `minLate` days, most first. */
export class LateComersDto extends AttendanceRangeDto {
  minLate: number;
  rows: StudentAttendanceRowDto[];
}
