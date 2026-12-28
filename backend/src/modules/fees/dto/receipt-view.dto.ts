import { Receipt } from '../entities/payment.entity';

/** One part of a payment: a line of an invoice it settled. */
export class ReceiptAllocationDto {
  id: string;
  /** Minor units. */
  amount: number;
  /** Set when the receipt was cancelled. */
  reversedAt: Date | null;
  invoiceId: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  invoiceLineId: string;
  description: string;
  /** `YYYY-MM` of the line. */
  period: string;
}

/** A receipt with its payment (payer, amount, channel) and what it settled. */
export class ReceiptViewDto extends Receipt {
  allocations: ReceiptAllocationDto[];
}
