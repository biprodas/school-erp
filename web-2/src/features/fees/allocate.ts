import type { FeeStatementDto } from "~/api/generated/model"

/** A line a payment can settle: on a live invoice, with something owed. */
export interface OpenLine {
  lineId: string
  invoiceId: string
  invoiceNumber: string
  /** `YYYY-MM` billed. */
  period: string
  dueDate: string
  description: string
  /** Minor units still owed. */
  outstanding: number
}

/**
 * A statement's open lines, oldest due first: by the invoice's due date,
 * then its number, then the line's place on it. This is the order a
 * payment settles them in.
 */
export function openLines(statement: FeeStatementDto): OpenLine[] {
  return statement.invoices
    .filter((i) => i.status !== "cancelled")
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || a.number.localeCompare(b.number)
    )
    .flatMap((i) =>
      (i.lines ?? [])
        .filter((l) => !l.cancelled && l.outstanding > 0)
        .map((l) => ({
          lineId: l.id,
          invoiceId: i.id,
          invoiceNumber: i.number,
          period: l.period,
          dueDate: i.dueDate,
          description: l.feeHead?.name ?? l.description,
          outstanding: l.outstanding,
        }))
    )
}

/**
 * Spreads `amount` over the lines in order (as the backend's `allocate`
 * does without explicit allocations). The result is sent as the payment's
 * allocations, so what the cashier saw is what is saved. Null when the
 * amount is more than everything owed.
 */
export function allocate(
  amount: number,
  lines: OpenLine[]
): Map<string, number> | null {
  const due = lines.reduce((n, l) => n + l.outstanding, 0)
  if (amount > due) return null
  const parts = new Map<string, number>()
  let left = amount
  for (const line of lines) {
    if (left <= 0) break
    const take = Math.min(left, line.outstanding)
    parts.set(line.lineId, take)
    left -= take
  }
  return parts
}
