"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller, useWatch } from "react-hook-form"

import type {
  OrganizationOverviewDto,
  SetLimitsDto,
} from "~/api/generated/model"
import {
  organizationChangePlan,
  organizationExtendTrial,
  organizationSetLimits,
} from "~/api/generated/platform-organizations"
import { usePlatformPlanFindAll } from "~/api/generated/platform-plans"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { ModuleChoices } from "../../plans/module-choices"
import { isPlanModule, LIMIT_KEYS, type LimitKey } from "../../plans/modules"
import { useConsoleFormat } from "../../use-console-format"
import {
  LIMIT_MODES,
  limitsSchema,
  parseCount,
  PLAN_CODES,
  planSchema,
  trialSchema,
  type LimitsForm,
  type PlanForm,
} from "../schemas"

export interface SchoolSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  school: OrganizationOverviewDto
}

const DAY_MS = 24 * 60 * 60 * 1000

/** After a change: the school's page, the list and the plans' counts. */
export function useSchoolSaved(onOpenChange: (open: boolean) => void) {
  const queryClient = useQueryClient()
  return async (title: string) => {
    await invalidateApi(
      queryClient,
      "/api/organizations",
      "/api/platform/plans",
      "/api/platform/audit-logs"
    )
    onOpenChange(false)
    toast.add({ title, type: "success", timeout: 4000 })
  }
}

/** The school's plan and the modules it has on top of it. */
export function ChangePlanSheet({
  open,
  onOpenChange,
  school,
}: SchoolSheetProps) {
  const t = useTranslations("admin.schools.planSheet")
  const tNames = useTranslations("admin.plans.names")
  const saved = useSchoolSaved(onOpenChange)
  const catalog = usePlatformPlanFindAll().data
  const current: PlanForm = {
    planCode: PLAN_CODES.find((c) => c === school.plan?.code) ?? "free",
    addOnModules: school.addOnModules.filter(isPlanModule),
  }

  const sheet = useMutationForm({
    schema: planSchema,
    defaultValues: current,
    submit: (form) =>
      organizationChangePlan(school.id, {
        planCode: form.planCode,
        // The add-ons offered are the backend's own list.
        addOnModules: form.addOnModules as never[],
      }),
    onSuccess: () => saved(t("saved")),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, school])

  const { control } = sheet.form
  const planCode = useWatch({ control, name: "planCode" })
  const plan = catalog?.plans.find((p) => p.code === planCode)

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <FormField
        id="school-plan"
        label={t("plan")}
        error={sheet.errorOf("planCode")}
      >
        <FormSelect
          id="school-plan"
          className="w-full"
          control={control}
          name="planCode"
        >
          {PLAN_CODES.map((code) => (
            <NativeSelectOption key={code} value={code}>
              {catalog?.plans.find((p) => p.code === code)?.name ??
                tNames(code)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {catalog && (
        <Controller
          control={control}
          name="addOnModules"
          render={({ field }) => (
            <ModuleChoices
              legend={t("addOns")}
              modules={catalog.addOnModules.filter(isPlanModule)}
              included={plan?.modules}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
      {school.onTrial && (
        <p className="text-sm text-muted-foreground">{t("onTrial")}</p>
      )}
    </FormSheet>
  )
}

/** More trial days, counted from its end, or from today once it is over. */
export function ExtendTrialSheet({
  open,
  onOpenChange,
  school,
}: SchoolSheetProps) {
  const t = useTranslations("admin.schools.trialSheet")
  const f = useConsoleFormat()
  const saved = useSchoolSaved(onOpenChange)
  const [now] = useState(() => Date.now())

  const sheet = useMutationForm({
    schema: trialSchema,
    defaultValues: { days: "15" },
    messages: { NOT_ON_TRIAL: t("notOnTrial") },
    submit: (form) =>
      organizationExtendTrial(school.id, { days: parseCount(form.days)! }),
    onSuccess: () => saved(t("saved")),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard({ days: "15" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const typed = useWatch({ control: sheet.form.control, name: "days" })
  const valid = trialSchema.safeParse({ days: typed }).success
  const from = Math.max(
    now,
    school.trialEndsAt ? new Date(school.trialEndsAt).getTime() : 0
  )
  const error = sheet.errorOf("days")

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <FormField id="trial-days" label={t("days")} error={error}>
        <Input
          id="trial-days"
          inputMode="numeric"
          autoComplete="off"
          {...sheet.form.register("days")}
          {...ariaFor("trial-days", error)}
        />
      </FormField>
      {valid && (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("newEnd", {
            date: f.date(new Date(from + parseCount(typed)! * DAY_MS)),
          })}
        </p>
      )}
    </FormSheet>
  )
}

/** The form for a school's own limits (`limitOverrides`). */
function toLimitsForm(school: OrganizationOverviewDto): LimitsForm {
  const one = (key: LimitKey) => {
    const own = school.limitOverrides?.[key]
    if (own === undefined) return { mode: "plan" as const, value: "" }
    if (own === null) return { mode: "unlimited" as const, value: "" }
    return { mode: "own" as const, value: String(own) }
  }
  return {
    students: one("students"),
    storageMb: one("storageMb"),
    users: one("users"),
    admins: one("admins"),
  }
}

/** Only what departs from the plan is sent; the rest follows it. */
export function toLimitsDto(form: LimitsForm): SetLimitsDto {
  return Object.fromEntries(
    LIMIT_KEYS.flatMap((key) => {
      const { mode, value } = form[key]
      if (mode === "plan") return []
      return [[key, mode === "own" ? parseCount(value) : null]]
    })
  )
}

/** Limits of the school's own, in place of its plan's. */
export function LimitsSheet({ open, onOpenChange, school }: SchoolSheetProps) {
  const t = useTranslations("admin.schools.limitsSheet")
  const tLimits = useTranslations("admin.limits")
  const f = useConsoleFormat()
  const saved = useSchoolSaved(onOpenChange)
  const plan = usePlatformPlanFindAll().data?.plans.find(
    (p) => p.code === school.effectivePlanCode
  )

  const sheet = useMutationForm({
    schema: limitsSchema,
    defaultValues: toLimitsForm(school),
    submit: (form) => organizationSetLimits(school.id, toLimitsDto(form)),
    onSuccess: () => saved(t("saved")),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(toLimitsForm(school))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, school])

  const { control, register } = sheet.form
  const values = useWatch({ control }) as LimitsForm
  const planLimit = (key: LimitKey) => {
    if (!plan) return t("modes.plan")
    const value = plan.limits[key]
    return t("planValue", {
      value: value === null ? tLimits("unlimited") : f.number(value),
    })
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      {LIMIT_KEYS.map((key) => {
        const error = sheet.errorOf(`${key}.value`)
        return (
          <fieldset key={key} className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">
              {tLimits(`names.${key}`)}
            </legend>
            <FormSelect
              className="w-full"
              aria-label={t("modeOf", { limit: tLimits(`names.${key}`) })}
              control={control}
              name={`${key}.mode`}
            >
              {LIMIT_MODES.map((mode) => (
                <NativeSelectOption key={mode} value={mode}>
                  {mode === "plan" ? planLimit(key) : t(`modes.${mode}`)}
                </NativeSelectOption>
              ))}
            </FormSelect>
            {values[key]?.mode === "own" && (
              <FormField id={`limit-${key}`} label={t("atMost")} error={error}>
                <Input
                  id={`limit-${key}`}
                  inputMode="numeric"
                  autoComplete="off"
                  {...register(`${key}.value`)}
                  {...ariaFor(`limit-${key}`, error)}
                />
              </FormField>
            )}
          </fieldset>
        )
      })}
    </FormSheet>
  )
}
