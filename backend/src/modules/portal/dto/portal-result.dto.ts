import { ApiProperty } from '@nestjs/swagger';

/** A published result, as the family's list shows it. */
export class PortalResultSummaryDto {
  id: string;
  /** The exam's name, or the combined result's. */
  name: string;
  sessionName: string;
  className: string;
  percentage: number;
  /** Null when the class is graded without grade points. */
  gpa: number | null;
  grade: string;
  passed: boolean;
  publishedAt: Date;
}

/** A child's published results, unless dues hold them back. */
export class PortalResultsDto {
  /** The school holds results until overdue fees are paid. */
  blocked: boolean;

  @ApiProperty({ enum: ['RESULTS_HELD_FOR_DUES'], nullable: true })
  reason: 'RESULTS_HELD_FOR_DUES' | null;

  /** Latest published first; past sessions too. Empty while blocked. */
  results: PortalResultSummaryDto[];
}
