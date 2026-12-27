import { Student } from '../entities/student.entity';

/** Where the student sits in the session the list is for. */
export class StudentPlacementDto {
  academicYearId: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  rollNo: string | null;
  /** The enrollment's status (`active`, `completed`, …). */
  status: string;
}

/** The primary guardian, for calling the family from the list. */
export class StudentGuardianSummaryDto {
  guardianId: string;
  name: string;
  phone: string | null;
  relation: string;
}

/**
 * A row of `GET /students`: the student plus their placement in the
 * filtered session (else the current one) and their primary guardian.
 */
export class StudentListItemDto extends Student {
  placement: StudentPlacementDto | null;
  primaryGuardian: StudentGuardianSummaryDto | null;
}
