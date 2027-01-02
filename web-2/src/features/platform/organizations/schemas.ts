import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"
import { latinDigits } from "~/lib/money"

import { PLAN_MODULES } from "../plans/modules"

const message = (key: FieldMessage) => ({ error: key })

/** Typed digits (Bangla ones too, separators ignored), or null. */
export function parseCount(text: string): number | null {
  const plain = latinDigits(text).replace(/[\s,]/g, "")
  return /^\d{1,9}$/.test(plain) ? Number(plain) : null
}

export const PLAN_CODES = ["free", "basic", "standard", "premium"] as const
export type PlanCode = (typeof PLAN_CODES)[number]

export const planSchema = z.object({
  planCode: z.enum(PLAN_CODES),
  addOnModules: z.array(z.enum(PLAN_MODULES)),
})
export type PlanForm = z.input<typeof planSchema>

/** `ExtendTrialDto`: at most this many days at a time. */
export const MAX_TRIAL_DAYS = 90
export const trialSchema = z.object({
  days: z.string().check(
    z.refine((text) => {
      const days = parseCount(text)
      return days !== null && days >= 1 && days <= MAX_TRIAL_DAYS
    }, message("trialDays"))
  ),
})
export type TrialForm = z.input<typeof trialSchema>

/** Follow the plan, no limit at all, or a number of the school's own. */
export const LIMIT_MODES = ["plan", "unlimited", "own"] as const
export type LimitMode = (typeof LIMIT_MODES)[number]

const limit = z.object({ mode: z.enum(LIMIT_MODES), value: z.string() }).check(
  z.refine((v) => v.mode !== "own" || parseCount(v.value) !== null, {
    ...message("invalidNumber"),
    path: ["value"],
  })
)
export const limitsSchema = z.object({
  students: limit,
  storageMb: limit,
  users: limit,
  admins: limit,
})
export type LimitsForm = z.input<typeof limitsSchema>

/** What becomes of the person who owned the school (`DemoteOldOwnerTo`). */
export const OLD_OWNER = ["admin", "member", "remove"] as const

export const transferSchema = z.object({
  newOwnerUserId: z.string().check(z.minLength(1, message("required"))),
  demoteOldOwnerTo: z.enum(OLD_OWNER),
})
export type TransferForm = z.input<typeof transferSchema>
