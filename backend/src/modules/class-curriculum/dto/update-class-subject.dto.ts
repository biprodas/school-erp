import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateClassSubjectDto } from './create-class-subject.dto';

/**
 * The class, subject and year identify the row and cannot change.
 * `components`, when given, replaces the subject's parts as a whole (in
 * one transaction; an empty list removes them), and `fullMarks` becomes
 * their total. Exams already made keep their own copies.
 */
export class UpdateClassSubjectDto extends PartialType(
  OmitType(CreateClassSubjectDto, [
    'classId',
    'subjectId',
    'academicYearId',
  ] as const),
) {}
