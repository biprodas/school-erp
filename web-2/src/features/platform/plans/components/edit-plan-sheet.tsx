"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { PlanDto } from "~/api/generated/model"
import { platformPlanUpdate } from "~/api/generated/platform-plans"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { useConsoleFormat } from "../../use-console-format"
import { ModuleChoices } from "../module-choices"
import { LIMIT_KEYS, PLAN_MODULES } from "../modules"
import { planEditSchema, toPlanDto, toPlanForm } from "../schemas"

/** A plan's price, modules and limits, for every school on it. */
export function EditPlanSheet({
  open,
  onOpenChange,
  plan,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: PlanDto
}) {
  const t = useTranslations("admin.plans")
  const tLimits = useTranslations("admin.limits")
  const f = useConsoleFormat()
  const queryClient = useQueryClient()

  const sheet = useMutationForm({
    schema: planEditSchema,
    defaultValues: toPlanForm(plan),
    submit: (form) => platformPlanUpdate(plan.code, toPlanDto(form)),
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/platform/plans",
        "/api/organizations",
        "/api/platform/audit-logs"
      )
      onOpenChange(false)
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(toPlanForm(plan))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan])

  const { register, control } = sheet.form
  const field = (
    name: "name" | "pricePerStudent" | "minFee",
    numeric: boolean
  ) => {
    const error = sheet.errorOf(name)
    return (
      <FormField id={`plan-${name}`} label={t(name)} error={error}>
        <Input
          id={`plan-${name}`}
          inputMode={numeric ? "decimal" : undefined}
          autoComplete="off"
          {...register(name)}
          {...ariaFor(`plan-${name}`, error)}
        />
      </FormField>
    )
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editNamed", { plan: plan.name })}
      form={sheet}
      submitLabel={t("save")}
    >
      <Alert>
        <AlertDescription>
          {t("affects", {
            count: plan.schoolCount,
            shown: f.number(plan.schoolCount),
          })}
        </AlertDescription>
      </Alert>
      {field("name", false)}
      {field("pricePerStudent", true)}
      {field("minFee", true)}
      <p className="text-sm text-muted-foreground">{t("emptyUnlimited")}</p>
      {LIMIT_KEYS.map((key) => {
        const error = sheet.errorOf(`limits.${key}`)
        return (
          <FormField
            key={key}
            id={`plan-limit-${key}`}
            label={tLimits(`names.${key}`)}
            error={error}
          >
            <Input
              id={`plan-limit-${key}`}
              inputMode="numeric"
              autoComplete="off"
              placeholder={tLimits("unlimited")}
              {...register(`limits.${key}`)}
              {...ariaFor(`plan-limit-${key}`, error)}
            />
          </FormField>
        )
      })}
      <Controller
        control={control}
        name="modules"
        render={({ field: modules }) => (
          <ModuleChoices
            legend={t("modules")}
            modules={PLAN_MODULES}
            value={modules.value}
            onChange={modules.onChange}
          />
        )}
      />
    </FormSheet>
  )
}
