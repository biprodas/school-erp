import { Payment, Receipt } from '../entities/payment.entity';
import { ReceiptStatus } from '../enums/fee.enum';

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
  /** Who took the payment and issued the receipt. */
  issuedByName: string | null;
  /** Who cancelled it, when it was. */
  cancelledByName: string | null;
}

/** A row of the payments list: the payment, its receipt and who took it. */
export class PaymentListItemDto extends Payment {
  receiptId: string | null;
  receiptNumber: string | null;
  receiptStatus: ReceiptStatus | null;
  receivedByName: string | null;
}
