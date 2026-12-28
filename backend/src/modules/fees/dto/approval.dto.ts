import { Adjustment } from '../entities/adjustment.entity';
import { StudentDiscount } from '../entities/discount.entity';

/** An adjustment with the student and invoice it is for and who acted. */
export class AdjustmentListItemDto extends Adjustment {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  invoiceNumber: string;
  requestedByName: string | null;
  decidedByName: string | null;
}

/** A student discount with who requested and decided it. */
export class StudentDiscountListItemDto extends StudentDiscount {
  requestedByName: string | null;
  decidedByName: string | null;
}

/** Requests waiting for `fees:approve_waiver`. */
export class PendingApprovalsDto {
  adjustments: number;
  discounts: number;
}
