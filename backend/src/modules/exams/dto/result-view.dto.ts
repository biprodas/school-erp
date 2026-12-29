import { ApiProperty } from '@nestjs/swagger';
import { ResultDefinition } from '../entities/result-definition.entity';
import { ExamStatus, ResultDefinitionAction } from '../enums/exam.enum';
import { ComponentGradeDto } from './mark-grid.dto';

/** Where a definition's results stand. */
export class ResultDefinitionStatusDto {
  sheets: number;
  /** Approved or published. */
  approved: number;
  /** Every exam has its mark sheets, and all of them are approved. */
  allApproved: boolean;
  /** Tabulated after the last approval, so publishing shows these numbers. */
  current: boolean;
  published: boolean;
}

/** One exam of a definition and how far its marks are for the class. */
export class ResultDefinitionExamDto {
  examId: string;
  /** Null when the exam was deleted. */
  name: string | null;
  @ApiProperty({ enum: ExamStatus, enumName: 'ExamStatus', nullable: true })
  status: ExamStatus | null;
  weight: number;
  sheets: number;
  approved: number;
}

export class ResultDefinitionDetailDto extends ResultDefinition {
  status: ResultDefinitionStatusDto;
  exams: ResultDefinitionExamDto[];
}

export class ResultDefinitionViewDto extends ResultDefinitionDetailDto {
  /** What the caller may do with it now. */
  @ApiProperty({
    enum: ResultDefinitionAction,
    enumName: 'ResultDefinitionAction',
    isArray: true,
  })
  actions: ResultDefinitionAction[];
}

export class ResultSubjectRowDto {
  classSubjectId: string;
  subjectName: string;
  subjectCode: string | null;
  marks: number;
  fullMarks: number;
  grade: string | null;
  point: number | null;
  passed: boolean;
  absent: boolean;
  exempt: boolean;
  isFourth: boolean;
  grace: number;
  /** Component marks, e.g. `CQ 55 · MCQ 22` (one-component subjects: ''). */
  parts: string;
  components: ComponentGradeDto[];
}

/** One student's row on the tabulation sheet. */
export class ResultRowDto {
  id: string;
  enrollmentId: string;
  studentId: string;
  admissionNumber: string;
  name: string;
  nameBn: string | null;
  rollNo: string | null;
  sectionId: string;
  sectionName: string;
  total: number;
  fullMarks: number;
  percentage: number;
  gpa: number | null;
  grade: string;
  passed: boolean;
  failedCount: number;
  graceUsed: number;
  positionSection: number | null;
  positionClass: number | null;
  remarks: string | null;
  publishedAt: Date | null;
  /** When the student's report card was made; null without one. */
  reportCardAt: Date | null;
  /** The remarks changed after the card was made. */
  reportCardOutdated: boolean;
  subjects: ResultSubjectRowDto[];
}

export class ResultViewDto extends ResultRowDto {
  /** The caller writes this student's remarks (their class teacher). */
  canRemark: boolean;
}

export class FailedResultDto extends ResultRowDto {
  /** Names of the subjects failed, the 4th left out. */
  failedSubjects: string[];
}

export class SubjectAnalysisDto {
  classSubjectId: string;
  subjectName: string;
  sat: number;
  absent: number;
  passed: number;
  failed: number;
  passRate: number | null;
  average: number | null;
  highest: number | null;
  lowest: number | null;
  /** Grade → how many students got it. */
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
  })
  grades: Record<string, number>;
}

/** How far a section's report cards are. */
export class SectionReportCardsDto {
  sectionId: string;
  sectionName: string;
  students: number;
  /** Students who have a card. */
  made: number;
  /** Of those, cards whose remarks changed since. */
  outdated: number;
  /** Students without remarks (0 when cards don't print remarks). */
  withoutRemarks: number;
  /** When the latest card was made. */
  lastMadeAt: Date | null;
}

export class ReportCardsStatusDto {
  /** The school's language for cards, used unless another is asked for. */
  @ApiProperty({ enum: ['en', 'bn'] })
  language: 'en' | 'bn';
  sections: SectionReportCardsDto[];
}

export class ReportCardLinkDto {
  /** A signed URL that works for a short time. */
  url: string;
}
