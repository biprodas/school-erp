import { StudentLeaveRequest } from '../entities/student-leave-request.entity';

/** An approved request, with how many taken registers it changed. */
export class ApprovedLeaveDto extends StudentLeaveRequest {
  /** Records set to Leave in registers already taken for those days. */
  registersUpdated: number;
}
