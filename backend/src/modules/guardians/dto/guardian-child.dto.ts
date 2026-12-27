import { StudentListItemDto } from '~/modules/students/dto/student-list-item.dto';
import { GuardianRelation } from '../enums/guardian-relation.enum';

/**
 * A row of `GET /guardians/:id/students`: the link and the student, with
 * their placement in the current session.
 */
export class GuardianChildDto {
  linkId: string;
  relation: GuardianRelation;
  isPrimary: boolean;
  isEmergency: boolean;
  student: StudentListItemDto;
}
