import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"
import { parseMoney, parsePercent } from "~/lib/money"

const message = (key: FieldMessage) => ({ error: key })

const name = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** Taka as typed; `parseMoney` turns it into poisha on submit. */
const money = z.string().check(
  z.trim(),
  z.minLength(1, message("required")),
  z.refine((v) => parseMoney(v) !== null, message("invalidAmount"))
)
const optionalMoney = z.string().check(
  z.trim(),
  z.refine((v) => v === "" || parseMoney(v) !== null, message("invalidAmount"))
)

/** A day of the month the API accepts for billing and due dates (1–28). */
const dayOfMonth = z.string().check(
  z.trim(),
  z.refine(
    (v) => v === "" || (/^\d+$/.test(v) && +v >= 1 && +v <= 28),
    message("dayOfMonth")
  )
)
const requiredDay = z.string().check(
  z.trim(),
  z.minLength(1, message("required")),
  z.refine((v) => /^\d+$/.test(v) && +v >= 1 && +v <= 28, message("dayOfMonth"))
)

const wholeNumber = (max: number) =>
  z.string().check(
    z.trim(),
    z.refine(
      (v) => v === "" || (/^\d+$/.test(v) && +v <= max),
      message("invalidNumber")
    )
  )

export const FEE_FREQUENCIES = [
  "monthly",
  "quarterly",
  "yearly",
  "one_time",
] as const

/** A fee head (`CreateFeeHeadDto`): Tuition, monthly. */
export const feeHeadSchema = z.object({
  name: name(80),
  nameBn: z.string().check(z.trim(), z.maxLength(80, message("tooLong"))),
  frequency: z.enum(FEE_FREQUENCIES, message("invalidChoice")),
  sortOrder: wholeNumber(10_000),
  isActive: z.boolean(),
})
export type FeeHeadForm = z.input<typeof feeHeadSchema>

/**
 * A class's fees for a session (`CreateFeeStructureDto`): an amount per
 * head, each head once, at least one.
 */
export const feeStructureSchema = z
  .object({
    name: name(120),
    classId: z.string().check(z.minLength(1, message("required"))),
    effectiveFrom: z.string(),
    effectiveTo: z.string(),
    items: z
      .array(
        z.object({
          feeHeadId: z.string().check(z.minLength(1, message("required"))),
          amount: money,
          dueDay: dayOfMonth,
          /** Kept as loaded: the form doesn't edit billing months. */
          months: z.nullable(z.array(z.number())),
        })
      )
      .check(z.minLength(1, message("chooseOne"))),
  })
  .check(
    z.refine(
      (s) =>
        !s.effectiveFrom || !s.effectiveTo || s.effectiveTo >= s.effectiveFrom,
      { ...message("endBeforeStart"), path: ["effectiveTo"] }
    ),
    z.refine(
      (s) => {
        const heads = s.items.map((i) => i.feeHeadId).filter(Boolean)
        return new Set(heads).size === heads.length
      },
      { ...message("partRepeated"), path: ["items"] }
    )
  )
export type FeeStructureForm = z.input<typeof feeStructureSchema>

export const DISCOUNT_CODES = [
  "sibling",
  "merit",
  "staff_child",
  "freedom_fighter",
  "custom",
] as const
export const DISCOUNT_KINDS = ["percent", "fixed"] as const

/**
 * A discount type (`CreateDiscountTypeDto`): a percentage (up to 100) or
 * a fixed amount per fee line, for every head or some.
 */
export const discountTypeSchema = z
  .object({
    name: name(80),
    code: z.enum(DISCOUNT_CODES, message("invalidChoice")),
    kind: z.enum(DISCOUNT_KINDS, message("invalidChoice")),
    value: z.string().check(z.trim(), z.minLength(1, message("required"))),
    appliesToHeadIds: z.array(z.string()),
    isActive: z.boolean(),
  })
  .check(
    z.refine(
      (d) => {
        const n =
          d.kind === "percent" ? parsePercent(d.value) : parseMoney(d.value)
        return d.value === "" || (n !== null && n > 0)
      },
      { ...message("invalidAmount"), path: ["value"] }
    )
  )
export type DiscountTypeForm = z.input<typeof discountTypeSchema>

export const FINE_KINDS = ["fixed", "per_day"] as const

/**
 * A late fine rule (`CreateLateFineRuleDto`): once, or per day up to a
 * cap, after a grace period; for one head or the whole invoice.
 */
export const lateFineSchema = z
  .object({
    name: name(80),
    feeHeadId: z.string(),
    kind: z.enum(FINE_KINDS, message("invalidChoice")),
    amount: money,
    graceDays: wholeNumber(365),
    maxAmount: optionalMoney,
    isActive: z.boolean(),
  })
  .check(
    z.refine((r) => parseMoney(r.amount) !== 0, {
      ...message("invalidAmount"),
      path: ["amount"],
    })
  )
export type LateFineForm = z.input<typeof lateFineSchema>

/** `PATCH /settings/fees`: billing and due days, grace, reminders. */
export const feeSettingsSchema = z.object({
  billingDay: requiredDay,
  dueDay: requiredDay,
  graceDays: z.string().check(
    z.trim(),
    z.minLength(1, message("required")),
    z.refine((v) => /^\d+$/.test(v) && +v <= 90, message("invalidNumber"))
  ),
  /** Days after the due date, comma separated: "3, 15" (up to 5). */
  reminderDays: z.string().check(
    z.trim(),
    z.refine((v) => reminderDays(v) !== null, message("invalidNumber"))
  ),
  blockResultsOnDues: z.boolean(),
})
export type FeeSettingsForm = z.input<typeof feeSettingsSchema>

/** `"15, 3"` → `[3, 15]`; null unless up to 5 whole days from 0 to 365. */
export function reminderDays(text: string): number[] | null {
  const parts = text
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean)
  if (parts.length > 5 || parts.some((d) => !/^\d+$/.test(d) || +d > 365)) {
    return null
  }
  return [...new Set(parts.map(Number))].sort((a, b) => a - b)
}

export const ADJUSTMENT_TYPES = ["waiver", "correction", "refund"] as const
export const LEDGER_ACCOUNTS = ["cash", "bank"] as const

/**
 * A refund, waiver or correction on one invoice line
 * (`RequestAdjustmentDto`). A correction lowers or raises what is owed;
 * the API takes it signed. The line's limits are checked by the API.
 */
export const adjustmentSchema = z
  .object({
    invoiceLineId: z.string().check(z.minLength(1, message("required"))),
    type: z.enum(ADJUSTMENT_TYPES, message("invalidChoice")),
    direction: z.enum(["lower", "raise"], message("invalidChoice")),
    amount: money,
    paidFrom: z.enum(LEDGER_ACCOUNTS, message("invalidChoice")),
    reason: name(500),
  })
  .check(
    z.refine((a) => parseMoney(a.amount) !== 0, {
      ...message("invalidAmount"),
      path: ["amount"],
    })
  )
export type AdjustmentForm = z.input<typeof adjustmentSchema>

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * A discount for one student (`RequestStudentDiscountDto`): a discount
 * type from a month, open-ended or to a month, optionally with its own
 * value (percent or taka, as the type's `kind`).
 */
export const studentDiscountSchema = z
  .object({
    discountTypeId: z.string().check(z.minLength(1, message("required"))),
    kind: z.enum(DISCOUNT_KINDS),
    value: z.string().check(z.trim()),
    fromPeriod: z
      .string()
      .check(
        z.minLength(1, message("required")),
        z.regex(MONTH, message("invalidDate"))
      ),
    toPeriod: z
      .string()
      .check(
        z.refine((v) => v === "" || MONTH.test(v), message("invalidDate"))
      ),
    reason: z.string().check(z.trim(), z.maxLength(500, message("tooLong"))),
  })
  .check(
    z.refine(
      (d) => {
        if (d.value === "") return true
        const n =
          d.kind === "percent" ? parsePercent(d.value) : parseMoney(d.value)
        return n !== null && n > 0
      },
      { ...message("invalidAmount"), path: ["value"] }
    ),
    z.refine((d) => d.toPeriod === "" || d.toPeriod >= d.fromPeriod, {
      ...message("endBeforeStart"),
      path: ["toPeriod"],
    })
  )
export type StudentDiscountForm = z.input<typeof studentDiscountSchema>

/** An expense voucher (`CreateExpenseDto`); files are picked separately. */
export const expenseSchema = z
  .object({
    categoryId: z.string().check(z.minLength(1, message("required"))),
    amount: money,
    paidFrom: z.enum(LEDGER_ACCOUNTS, message("invalidChoice")),
    date: z
      .string()
      .check(
        z.minLength(1, message("required")),
        z.regex(/^\d{4}-\d{2}-\d{2}$/, message("invalidDate"))
      ),
    note: z.string().check(z.trim(), z.maxLength(1000, message("tooLong"))),
  })
  .check(
    z.refine((e) => parseMoney(e.amount) !== 0, {
      ...message("invalidAmount"),
      path: ["amount"],
    })
  )
export type ExpenseForm = z.input<typeof expenseSchema>
