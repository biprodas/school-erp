import { IsDefined, IsNotEmpty, IsUUID } from 'class-validator';

export class CreateClassSubjectGroupDto {
  @IsDefined()
  @IsUUID('4')
  @IsNotEmpty()
  classId: string;

  @IsDefined()
  @IsUUID('4')
  @IsNotEmpty()
  subjectGroupId: string;

  @IsDefined()
  @IsUUID('4')
  @IsNotEmpty()
  academicYearId: string;
}
