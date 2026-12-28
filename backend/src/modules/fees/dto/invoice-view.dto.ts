import { OmitType } from '@nestjs/swagger';
import { Invoice, InvoiceLine } from '../entities/invoice.entity';
import {
  PaymentChannel,
  PaymentStatus,
  ReceiptStatus,
} from '../enums/fee.enum';

/** An invoice line with what is still owed on it. */
export class InvoiceLineViewDto extends InvoiceLine {
  /** `net − adjusted − allocated + refunded`, minor units. */
  outstanding: number;
}

/** An invoice with what is still owed on it (and on each line). */
export class InvoiceViewDto extends OmitType(Invoice, ['lines'] as const) {
  /** Minor units; 0 for paid and cancelled invoices. */
  outstanding: number;
  lines?: InvoiceLineViewDto[];
}

/** A student's invoices and what they owe in all (cancelled ones excluded). */
export class FeeStatementDto {
  studentId: string;
  /** Minor units, as are the other totals. */
  billed: number;
  discounts: number;
  adjusted: number;
  collected: number;
  outstanding: number;
  invoices: InvoiceViewDto[];
  /** Payments that settled these invoices, newest first. */
  payments: StatementPaymentDto[];
}

/**
 * A payment on a statement. A guardian's payment can settle several
 * children's invoices: `applied` is the part that went to this statement.
 */
export class StatementPaymentDto {
  id: string;
  /** The whole payment, minor units. */
  amount: number;
  /** The part of it allocated to these students' invoices. */
  applied: number;
  channel: PaymentChannel;
  status: PaymentStatus;
  receivedAt: Date;
  receiptId: string | null;
  receiptNumber: string | null;
  receiptStatus: ReceiptStatus | null;
}

/** What a billing run would add, for one class or the whole school. */
export class BillingPreviewTotalsDto {
  /** Active students with fees that bill in the period. */
  students: number;
  /** Of them, those who would get new lines (the rest are billed already). */
  studentsToBill: number;
  /** New invoice lines. */
  lines: number;
  /** Minor units before discounts. */
  amount: number;
  discount: number;
  /** `amount − discount`. */
  net: number;
}

export class BillingPreviewClassDto extends BillingPreviewTotalsDto {
  classId: string;
  className: string;
}

/** `POST /invoices/generate/preview`: a run worked out, nothing written. */
export class BillingPreviewDto {
  /** `YYYY-MM`. */
  period: string;
  academicYearId: string;
  classes: BillingPreviewClassDto[];
  totals: BillingPreviewTotalsDto;
}
