import { OmitType } from '@nestjs/swagger';
import { PromotionBatchItem } from '../entities/promotion-batch-item.entity';
import { PromotionBatch } from '../entities/promotion-batch.entity';

/** How many students get each outcome. */
export class PromotionSummaryDto {
  promote: number;
  detain: number;
  conditional: number;
  graduate: number;
}

/** A batch with its items and a count per outcome (the preview). */
export class PromotionPreviewDto extends OmitType(PromotionBatch, [
  'items',
] as const) {
  items: PromotionBatchItem[];
  summary: PromotionSummaryDto;
}
