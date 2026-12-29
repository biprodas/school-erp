import { ApiExtraModels, ApiProperty, getSchemaPath } from '@nestjs/swagger';
import type { ComponentResult, SubjectResult } from '~/modules/grading/engine';
import { MarkSheetAction, MarkSheetStatus } from '../enums/exam.enum';

/** One of an exam's mark sheets (`GET /exams/:id/mark-sheets`). */
export class MarkSheetListItemDto {
  id: string;
  examSubjectId: string;
  classSubjectId: string;
  classId: string;
  className: string;
  subjectName: string;
  sectionId: string;
  sectionName: string;
  status: MarkSheetStatus;
  submittedAt: Date | null;
  approvedAt: Date | null;
  /** Why it went back to draft; null when it never did. */
  reopenReason: string | null;
  /** Any mark is entered. */
  started: boolean;
  /** The caller may enter this subject's marks in this section. */
  canEnter: boolean;
  /** The workflow steps the caller may take now. */
  @ApiProperty({
    enum: MarkSheetAction,
    enumName: 'MarkSheetAction',
    isArray: true,
  })
  actions: MarkSheetAction[];
}

/** What is entered for one component; `value` is null when absent or exempt. */
export class MarkCellDto {
  value: number | null;
  absent: boolean;
  exempt: boolean;
}

export class ComponentGradeDto implements ComponentResult {
  /** The component (`cq`, `mcq`, …). */
  code: string;
  fullMarks: number;
  value: number | null;
  absent: boolean;
  exempt: boolean;
  passed: boolean;
}

/** The engine's grade for what is entered so far. */
export class SubjectGradeDto implements SubjectResult {
  id: string;
  /** After rounding and grace. */
  marks: number;
  /** As entered (sum of components). */
  rawMarks: number;
  /** Full marks of the components not exempt. */
  fullMarks: number;
  percentage: number;
  /** Null when exempt. */
  letter: string | null;
  point: number | null;
  passed: boolean;
  /** Absent in every component. */
  absent: boolean;
  /** Exempt in every component. */
  exempt: boolean;
  grace: number;
  /** Components below their own pass mark. */
  failedComponents: string[];
  components: ComponentGradeDto[];
  isFourth: boolean;
  compulsory: boolean;
}

@ApiExtraModels(MarkCellDto)
export class MarkGridStudentDto {
  enrollmentId: string;
  studentId: string;
  admissionNumber: string;
  name: string;
  rollNo: string | null;
  isFourth: boolean;
  /** Still enrolled in the section. */
  active: boolean;
  /**
   * Sits the subject here. False for a student kept in the grid only because
   * marks exist (they left, or dropped the subject): those can't change.
   */
  sits: boolean;
  /** Component id → cell (missing = not entered). */
  @ApiProperty({
    type: 'object',
    additionalProperties: { $ref: getSchemaPath(MarkCellDto) },
  })
  marks: Record<string, MarkCellDto>;
  /** Every component entered (a value, absent or exempt). */
  complete: boolean;
  computed: SubjectGradeDto;
}

export class MarkGridSheetDto {
  id: string;
  status: MarkSheetStatus;
  sectionId: string;
  sectionName: string;
  className: string;
  examId: string;
  examName: string;
  subjectName: string;
  firstSubmittedAt: Date | null;
  submittedAt: Date | null;
  verifiedAt: Date | null;
  approvedAt: Date | null;
  reopenedAt: Date | null;
  reopenReason: string | null;
}

export class MarkGridComponentDto {
  id: string;
  component: string;
  fullMarks: number;
  passMarks: number | null;
}

export class MarkGridSubjectDto {
  id: string;
  classSubjectId: string;
  fullMarks: number;
  passMarks: number | null;
  components: MarkGridComponentDto[];
}

export class MarkGridSystemDto {
  id: string;
  name: string;
}

/** A mark sheet as the entry grid shows it. */
export class MarkGridDto {
  sheet: MarkGridSheetDto;
  subject: MarkGridSubjectDto;
  gradingSystem: MarkGridSystemDto;
  /** By roll number. */
  students: MarkGridStudentDto[];
}

/** `GET` and `PUT /mark-sheets/:id/marks`. */
export class MarkGridViewDto extends MarkGridDto {
  /** The caller teaches the subject here, or enters marks school-wide. */
  canEnter: boolean;
  /** The workflow steps the caller may take now. */
  @ApiProperty({
    enum: MarkSheetAction,
    enumName: 'MarkSheetAction',
    isArray: true,
  })
  actions: MarkSheetAction[];
}
