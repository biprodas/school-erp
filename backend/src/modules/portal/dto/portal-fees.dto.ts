import { ApiProperty } from '@nestjs/swagger';
import { StatementPaymentDto } from '~/modules/fees/dto/invoice-view.dto';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';

// Only what a family should see: staff notes, who made or cancelled a
// bill and why stay on the staff statement (`FeeStatementDto`).

export class PortalInvoiceLineDto {
  id: string;
  description: string;
  /** Minor units, as are all amounts here. */
  amount: number;
  discount: number;
}

/** A bill; cancelled ones are left out. */
export class PortalInvoiceDto {
  id: string;
  number: string;
  /** `YYYY-MM` billed. */
  period: string;
  dueDate: string;

  @ApiProperty({ enum: InvoiceStatus, enumName: 'InvoiceStatus' })
  status: InvoiceStatus;

  /** What was billed, discounts taken off. */
  netTotal: number;
  /** Waived or corrected since: lowers what is due (negative raises it). */
  adjustedTotal: number;
  /** Paid, refunds taken off. */
  paid: number;
  outstanding: number;
  lines: PortalInvoiceLineDto[];
}

/** A child's bills and payments. */
export class PortalFeesDto {
  outstanding: number;
  /** The part of it past its due date. */
  overdue: number;
  /** Oldest due first. */
  invoices: PortalInvoiceDto[];
  /** Newest first; a guardian's payment can cover several children. */
  payments: StatementPaymentDto[];
}
