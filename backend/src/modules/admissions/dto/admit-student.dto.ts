import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateGuardianDto } from '~/modules/guardians/dto/create-guardian.dto';
import { GuardianRelation } from '~/modules/guardians/enums/guardian-relation.enum';
import { CreateStudentDto } from '~/modules/students/dto/create-student.dto';

/** Where the student is placed: a section of their class in a session. */
export class AdmissionEnrollmentDto {
  @IsDefined()
  @IsUUID('4')
  academicYearId: string;

  @IsDefined()
  @IsUUID('4')
  classId: string;

  @IsDefined()
  @IsUUID('4')
  sectionId: string;

  @IsOptional()
  @IsUUID('4')
  subjectGroupId?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  rollNo?: string;

  /** A full section; needs `enrollments:override_capacity`. */
  @IsOptional()
  @IsBoolean()
  overrideCapacity?: boolean;
}

/**
 * One guardian: an existing one by id, or a new one (a new one whose phone
 * matches an existing guardian links that guardian instead).
 */
export class AdmissionGuardianDto {
  @IsOptional()
  @IsUUID('4')
  guardianId?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateGuardianDto)
  createGuardian?: CreateGuardianDto;

  @IsDefined()
  @IsEnum(GuardianRelation)
  relation: GuardianRelation;

  /** The family's main contact; the first guardian when none is marked. */
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

/** `POST /admissions`: the student, their enrollment and guardians at once. */
export class AdmitStudentDto {
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateStudentDto)
  student: CreateStudentDto;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => AdmissionEnrollmentDto)
  enrollment: AdmissionEnrollmentDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AdmissionGuardianDto)
  guardians?: AdmissionGuardianDto[];
}

/** What the admit form needs to know before it starts. */
export class AdmissionOptionsDto {
  /** The school lets staff type a student ID (`numbering.allowManualStudentId`). */
  allowManualStudentId: boolean;
}

/** What an admission made. */
export class AdmissionResultDto {
  studentId: string;
  admissionNumber: string;
  enrollmentId: string;
  guardianIds: string[];
}
