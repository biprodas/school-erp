import { ApiProperty } from '@nestjs/swagger';
import type { StudentLeaveRequest } from '~/modules/attendance/entities/student-leave-request.entity';
import { StudentLeaveStatus } from '~/modules/attendance/enums/attendance.enum';

/** A child's leave request, as the family sees it. */
export class PortalLeaveRequestDto {
  id: string;
  fromDate: string;
  /** Inclusive. */
  toDate: string;
  reason: string;

  @ApiProperty({ enum: StudentLeaveStatus, enumName: 'StudentLeaveStatus' })
  status: StudentLeaveStatus;

  hasAttachment: boolean;
  /** What the class teacher wrote with the decision. */
  decisionNote: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

export const toPortalLeave = (
  leave: StudentLeaveRequest,
): PortalLeaveRequestDto => ({
  id: leave.id,
  fromDate: leave.fromDate,
  toDate: leave.toDate,
  reason: leave.reason,
  status: leave.status,
  hasAttachment: leave.attachmentFileId !== null,
  decisionNote: leave.decisionNote,
  decidedAt: leave.decidedAt,
  createdAt: leave.createdAt,
});
