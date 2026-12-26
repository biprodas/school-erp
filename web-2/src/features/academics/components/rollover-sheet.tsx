"use client"

import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { AcademicYear } from "~/api/generated/model"
import { rolloverStart } from "~/api/generated/tenant-academic-years"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Checkbox } from "~/components/ui/checkbox"
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { trackJob } from "~/features/jobs/jobs"
import { SessionPicker } from "~/features/pickers/pickers"

import { rolloverSchema, type RolloverForm } from "../schemas"

const PARTS = ["sections", "curriculum", "teachers"] as const

const EMPTY: RolloverForm = {
  fromYearId: "",
  sections: true,
  curriculum: true,
  teachers: false,
  merge: false,
}

/**
 * Copies another session's sections, curriculum and teachers into
 * `target` as a background job (`POST /academic-years/:id/rollover`).
 * Students are never moved.
 */
export function RolloverSheet({
  open,
  onOpenChange,
  target,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: AcademicYear | null
}) {
  const t = useTranslations("academics.rollover")

  const sheet = useMutationForm({
    schema: rolloverSchema,
    defaultValues: EMPTY,
    submit: ({ fromYearId, merge, ...include }) =>
      rolloverStart(target!.id, {
        fromYearId,
        include,
        mode: merge ? "merge" : "refuse",
      }),
    messages: {
      ROLLOVER_TARGET_NOT_EMPTY: t("notEmpty"),
      ROLLOVER_SAME_SESSION: t("sameSession"),
    },
    onSuccess: (job) => {
      trackJob({ id: job.id, label: t("jobLabel", { name: target!.name }) })
      toast.add({ title: t("started"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target])

  const { control } = sheet.form
  const partsError = sheet.errorOf("sections")

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: target?.name ?? "" })}
      description={t("description")}
      form={sheet}
      submitLabel={t("start")}
    >
      <Controller
        control={control}
        name="fromYearId"
        render={({ field }) => (
          <SessionPicker
            label={t("from")}
            value={field.value || null}
            onChange={(id) => field.onChange(id ?? "")}
            error={sheet.errorOf("fromYearId")}
          />
        )}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">{t("copy")}</legend>
        {PARTS.map((part) => (
          <Controller
            key={part}
            control={control}
            name={part}
            render={({ field }) => (
              <label className="flex items-start gap-3 text-sm">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) =>
                    field.onChange(checked === true)
                  }
                  onBlur={field.onBlur}
                  aria-invalid={partsError ? true : undefined}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{t(part)}</span>
                  <span className="text-muted-foreground">
                    {t(`${part}Hint`)}
                  </span>
                </span>
              </label>
            )}
          />
        ))}
        {partsError && (
          <p role="alert" className="text-sm text-destructive">
            {partsError}
          </p>
        )}
      </fieldset>
      <Controller
        control={control}
        name="merge"
        render={({ field }) => (
          <label className="flex items-start justify-between gap-4 text-sm">
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("merge")}</span>
              <span className="text-muted-foreground">{t("mergeHint")}</span>
            </span>
            <Switch
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
            />
          </label>
        )}
      />
      <p className="text-sm text-muted-foreground">{t("studentsStay")}</p>
    </FormSheet>
  )
}
