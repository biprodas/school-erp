import { Expense } from '../entities/ledger.entity';
import { LedgerAccount } from '../enums/fee.enum';

/** A voucher with who recorded and who voided it. */
export class ExpenseListItemDto extends Expense {
  createdByName: string | null;
  voidedByName: string | null;
}

/** A file attached to a voucher, with a short-lived download link. */
export class ExpenseAttachmentDto {
  fileId: string;
  name: string;
  mime: string;
  size: number;
  url: string;
}

export class ExpenseDetailDto extends ExpenseListItemDto {
  attachments: ExpenseAttachmentDto[];
}

/**
 * A movement in the cash or bank book. `sourceType` says what wrote it:
 * `payment`, `payment_reversal` (both with the payment's id), `refund`
 * (the adjustment's), `expense` and `expense_void` (the voucher's).
 */
export class LedgerBookEntryDto {
  id: string;
  date: string;
  description: string;
  sourceType: string;
  sourceId: string;
  /** Minor units, as are the other amounts. */
  income: number;
  expense: number;
  /** After this entry. */
  balance: number;
}

/** One account's book over a date range, with running balances. */
export class LedgerBookDto {
  account: LedgerAccount;
  from: string;
  to: string;
  opening: number;
  income: number;
  expense: number;
  closing: number;
  entries: LedgerBookEntryDto[];
}
