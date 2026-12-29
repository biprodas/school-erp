import { ExamSubject } from '../entities/exam-subject.entity';

/** An exam's subject as the setup screen lists it. */
export class ExamSubjectViewDto extends ExamSubject {
  /** Marks have been entered: its scheme is fixed and it stays in the exam. */
  hasMarks: boolean;
}
