import { z } from "zod/mini"

import { OrganizationStatus, OrganizationType } from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"
import { latinDigits } from "~/lib/money"
import { normalizePhone } from "~/lib/phone"
import { slugSchema } from "~/lib/tenancy/slug-schema"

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
const isTrialLength = (text: string) => {
  const days = parseCount(text)
  return days !== null && days >= 1 && days <= MAX_TRIAL_DAYS
}
export const trialSchema = z.object({
  days: z.string().check(z.refine(isTrialLength, message("trialDays"))),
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

export const SCHOOL_TYPES = Object.values(OrganizationType)

const schoolName = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, message("schoolNameRequired")),
    z.minLength(3, message("schoolNameTooShort")),
    z.maxLength(100, message("schoolNameTooLong"))
  )

/** `UpdateOrganizationDto` without the status, which has its own sheet. */
export const schoolDetailsSchema = z.object({
  name: schoolName,
  type: z.enum(OrganizationType),
})
export type SchoolDetailsForm = z.input<typeof schoolDetailsSchema>

export const statusSchema = z.object({ status: z.enum(OrganizationStatus) })
export type StatusForm = z.input<typeof statusSchema>

/** On a trial first, or on its plan from today. */
export const SCHOOL_STARTS = ["trial", "active"] as const

/** `CreateOrganizationDto`: the owner needs an email or a phone number. */
export const createSchoolSchema = z
  .object({
    name: schoolName,
    slug: slugSchema,
    type: z.enum(OrganizationType),
    planCode: z.enum(PLAN_CODES),
    start: z.enum(SCHOOL_STARTS),
    days: z.string(),
    ownerName: z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(160, message("tooLong"))
      ),
    ownerEmail: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || z.email().safeParse(value).success,
        message("emailInvalid")
      )
    ),
    ownerPhone: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || normalizePhone(value) !== null,
        message("phoneInvalid")
      )
    ),
  })
  .check(
    z.refine((v) => v.start !== "trial" || isTrialLength(v.days), {
      ...message("trialDays"),
      path: ["days"],
    }),
    z.refine((v) => v.ownerEmail !== "" || v.ownerPhone !== "", {
      ...message("phoneOrEmail"),
      path: ["ownerEmail"],
    })
  )
export type CreateSchoolForm = z.input<typeof createSchoolSchema>
