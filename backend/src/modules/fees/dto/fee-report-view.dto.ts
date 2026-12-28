import { PaymentChannel, ReceiptStatus } from '../enums/fee.enum';

/**
 * Amounts by how far past the due date they are (minor units). `current`
 * is not yet due; the rest count days overdue.
 */
export class AgingBucketsDto {
  current: number;
  '0-30': number;
  '31-60': number;
  '61-90': number;
  '90+': number;
}

/** One student on the due list. */
export class DueStudentDto {
  studentId: string;
  admissionNumber: string;
  name: string;
  rollNo: string | null;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  /** Everything still owed, in minor units. */
  outstanding: number;
  /** The part past its due date. */
  overdue: number;
  oldestDueDate: string;
  buckets: AgingBucketsDto;
}

export class DueTotalsDto {
  students: number;
  outstanding: number;
  buckets: AgingBucketsDto;
}

/** Who owes what on `asOf`, oldest dues first within a class and section. */
export class DuesReportDto {
  asOf: string;
  students: DueStudentDto[];
  totals: DueTotalsDto;
}

export class DefaultersReportDto {
  asOf: string;
  minDays: number;
  minAmount: number;
  students: DueStudentDto[];
}

/**
 * Billed against collected for one month. demand = billed − discounts −
 * adjusted; outstanding = demand − collected (collected is net of refunds).
 */
export class DemandPeriodDto {
  period: string;
  billed: number;
  discounts: number;
  adjusted: number;
  demand: number;
  collected: number;
  outstanding: number;
}

export class DemandTotalsDto {
  billed: number;
  discounts: number;
  adjusted: number;
  demand: number;
  collected: number;
  outstanding: number;
}

export class CollectionVsDemandDto {
  periods: DemandPeriodDto[];
  totals: DemandTotalsDto;
}

/**
 * What payments settled under one fee head. `head` is null for late fines
 * and lines without a head; `kind` tells them apart.
 */
export class HeadCollectionDto {
  feeHeadId: string | null;
  head: string | null;
  kind: string;
  amount: number;
}

export class HeadWiseReportDto {
  from: string;
  to: string;
  heads: HeadCollectionDto[];
  total: number;
}

export class DiscountTypeTotalDto {
  discountTypeId: string;
  /** Empty when the type has since been deleted. */
  name: string;
  /** Invoice lines it reduced. */
  lines: number;
  amount: number;
}

export class DiscountReportDto {
  from: string;
  to: string;
  types: DiscountTypeTotalDto[];
  total: number;
}

/** A receipt in a collector's day; cancelled ones are listed, not counted. */
export class CollectionReceiptDto {
  paymentId: string;
  number: string;
  status: ReceiptStatus;
  amount: number;
  channel: PaymentChannel;
  studentId: string | null;
  payer: string;
  receivedAt: Date;
}

export class CollectorDayDto {
  receivedBy: string | null;
  receivedByName: string | null;
  /** Valid receipts. */
  count: number;
  total: number;
  /** Per channel (`cash`, `cheque`, …), valid receipts only. */
  byChannel: Record<string, number>;
  /** What cancelled receipts would have added. */
  cancelled: number;
  receipts: CollectionReceiptDto[];
}

export class DailyCollectionReportDto {
  date: string;
  collectors: CollectorDayDto[];
  total: number;
}
