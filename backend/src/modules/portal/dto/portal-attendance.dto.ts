import { ApiProperty } from '@nestjs/swagger';
import { AttendanceTallyDto } from '~/modules/attendance/dto/attendance-report-view.dto';
import { CountsAs } from '~/modules/attendance/enums/attendance.enum';

/** A day whose register was taken. */
export class PortalAttendanceDayDto {
  date: string;
  /** The school's own status code, e.g. `P`. */
  status: string;
  label: string;
  labelBn: string;

  @ApiProperty({ enum: CountsAs, enumName: 'CountsAs' })
  countsAs: CountsAs;
}

/** A holiday of the child's class; `dateTo` is inclusive. */
export class PortalHolidayDto {
  name: string;
  nameBn: string | null;
  dateFrom: string;
  dateTo: string;
}

export class PortalAttendanceSessionDto extends AttendanceTallyDto {
  from: string;
  /** Today, or the session's last day when it has ended. */
  to: string;
}

/** One month of a child's attendance, with the session so far. */
export class PortalAttendanceDto {
  /** First and last day of the month. */
  from: string;
  to: string;
  /** The month's days by kind, and its percentage. */
  tally: AttendanceTallyDto;
  /** Oldest first; days without a register are left out. */
  days: PortalAttendanceDayDto[];
  holidays: PortalHolidayDto[];
  /** Null when the session has no dates. */
  session: PortalAttendanceSessionDto | null;
}
