import type { GradingTemplate } from '~/shared/templates';
import type {
  Division,
  GradeBand,
  GradingKind,
  GradingRules,
} from '../engine/types';

export class GradeBandViewDto implements GradeBand {
  letter: string;
  minPercent: number;
  /** Shown on scales; grading looks up by `minPercent`. */
  maxPercent: number;
  point: number;
  isFail: boolean;
}

export class FourthSubjectViewDto {
  enabled: boolean;
  /** Only the points above this are added. */
  threshold: number;
}

export class GraceViewDto {
  perSubject: number;
  total: number;
}

export class DivisionViewDto implements Division {
  name: string;
  minPercent: number;
}

/** A system's rules, all filled in. */
export class GradingRulesViewDto implements GradingRules {
  markRounding: 'none' | 'up' | 'nearest';
  /** Every component must reach its own pass mark. */
  componentPass: boolean;
  /** Failing a subject other than the 4th fails the result. */
  failedSubjectFailsResult: boolean;
  fourthSubject: FourthSubjectViewDto;
  /** Highest GPA; null for no cap. */
  gpaCap: number | null;
  gpaRounding: 'round' | 'truncate';
  /** Marks added only to reach a pass; null for none. */
  grace: GraceViewDto | null;
  /** Percentage systems only. */
  divisions: DivisionViewDto[];
  /** Overall grade of a failed result. */
  failGrade: string;
}

/** What a grading system can be made from. */
export class GradingTemplateDto implements GradingTemplate {
  code: string;
  name: string;
  description: string;
  kind: GradingKind;
  /** Highest grade point (0 for percentage systems). */
  scale: number;
  bands: GradeBandViewDto[];
  rules: GradingRulesViewDto;
}
