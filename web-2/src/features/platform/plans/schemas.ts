import { z } from "zod/mini"

import type { PlanDto, UpdatePlanDto } from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"
import { moneyInput, parseMoney } from "~/lib/money"

import { parseCount } from "../organizations/schemas"
import { isPlanModule, PLAN_MODULES } from "./modules"

const message = (key: FieldMessage) => ({ error: key })

const money = z
  .string()
  .check(
    z.refine((text) => parseMoney(text) !== null, message("invalidAmount"))
  )
/** Empty means no limit. */
const limit = z
  .string()
  .check(
    z.refine(
      (text) => text.trim() === "" || parseCount(text) !== null,
      message("invalidNumber")
    )
  )

export const planEditSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(80, message("tooLong"))
    ),
  pricePerStudent: money,
  minFee: money,
  modules: z.array(z.enum(PLAN_MODULES)),
  limits: z.object({
    students: limit,
    storageMb: limit,
    users: limit,
    admins: limit,
  }),
})
export type PlanEditForm = z.input<typeof planEditSchema>

const typed = (value: number | null) => (value === null ? "" : String(value))

export const toPlanForm = (plan: PlanDto): PlanEditForm => ({
  name: plan.name,
  pricePerStudent: moneyInput(plan.pricePerStudent),
  minFee: moneyInput(plan.minFee),
  modules: plan.modules.filter(isPlanModule),
  limits: {
    students: typed(plan.limits.students),
    storageMb: typed(plan.limits.storageMb),
    users: typed(plan.limits.users),
    admins: typed(plan.limits.admins),
  },
})

export const toPlanDto = (form: PlanEditForm): UpdatePlanDto => ({
  name: form.name,
  pricePerStudent: parseMoney(form.pricePerStudent)!,
  minFee: parseMoney(form.minFee)!,
  modules: form.modules,
  limits: {
    students: parseCount(form.limits.students),
    storageMb: parseCount(form.limits.storageMb),
    users: parseCount(form.limits.users),
    admins: parseCount(form.limits.admins),
  },
})
