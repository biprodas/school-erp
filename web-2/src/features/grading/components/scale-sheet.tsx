"use client"

import { useQueryClient } from "@tanstack/react-query"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller, useFieldArray } from "react-hook-form"

import type { GradingSystem } from "~/api/generated/model"
import { gradingSystemReplaceScale } from "~/api/generated/tenant-grading"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  MAX_BANDS,
  MIN_BANDS,
  scaleItems,
  scaleSchema,
  scaleValues,
} from "../schemas"

/**
 * A system's grades: each letter with the percentage it starts at, its
 * grade point (not on percentage systems) and whether it fails. A grade
 * runs up to the next one, so there are no gaps to get wrong.
 */
export function ScaleSheet({
  open,
  onOpenChange,
  system,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  system: GradingSystem | null
}) {
  "use no memo" // reads react-hook-form's mutable errors (use-mutation-form)
  const t = useTranslations("grading.scaleForm")
  const queryClient = useQueryClient()
  const values = scaleValues(system?.items ?? [])
  const sheet = useMutationForm({
    schema: scaleSchema,
    defaultValues: values,
    submit: (form) =>
      gradingSystemReplaceScale(system!.id, { items: scaleItems(form) }),
    messages: { INVALID_GRADE_SCALE: t("invalid") },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/grading-systems")
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })
  const { discard, form, errorOf } = sheet
  useEffect(() => {
    if (open) discard(values)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, system])

  const bands = useFieldArray({ control: form.control, name: "bands" })
  const points = system?.kind !== "percentage"

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: system?.name ?? "" })}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <ul className="flex flex-col gap-3" aria-label={t("grades")}>
        {bands.fields.map((band, index) => {
          const base = `bands.${index}` as const
          const id = `gb-${index}`
          const letterError = errorOf(`${base}.letter`)
          const minError = errorOf(`${base}.minPercent`)
          const pointError = errorOf(`${base}.point`)
          const failError = errorOf(`${base}.isFail`)
          return (
            <li
              key={band.id}
              className="flex flex-col gap-2 border-b pb-3 last:border-b-0"
            >
              <div
                className={
                  points
                    ? "grid grid-cols-[1.4fr_1fr_1fr] items-start gap-2"
                    : "grid grid-cols-[1.4fr_1fr] items-start gap-2"
                }
              >
                <FormField
                  id={`${id}-letter`}
                  label={t("grade", { n: index + 1 })}
                  error={letterError}
                >
                  <Input
                    id={`${id}-letter`}
                    autoComplete="off"
                    {...form.register(`${base}.letter`)}
                    {...ariaFor(`${id}-letter`, letterError)}
                  />
                </FormField>
                <FormField id={`${id}-min`} label={t("from")} error={minError}>
                  <Input
                    id={`${id}-min`}
                    inputMode="decimal"
                    autoComplete="off"
                    {...form.register(`${base}.minPercent`)}
                    {...ariaFor(`${id}-min`, minError)}
                  />
                </FormField>
                {points && (
                  <FormField
                    id={`${id}-point`}
                    label={t("point")}
                    error={pointError}
                  >
                    <Input
                      id={`${id}-point`}
                      inputMode="decimal"
                      autoComplete="off"
                      {...form.register(`${base}.point`)}
                      {...ariaFor(`${id}-point`, pointError)}
                    />
                  </FormField>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <Controller
                  control={form.control}
                  name={`${base}.isFail`}
                  render={({ field }) => (
                    <label className="flex w-fit items-center gap-2 text-sm">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          field.onChange(checked === true)
                        }
                        onBlur={field.onBlur}
                        {...ariaFor(`${id}-fail`, failError)}
                      />
                      {t("fails")}
                    </label>
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={bands.fields.length <= MIN_BANDS}
                  aria-label={t("remove", { n: index + 1 })}
                  onClick={() => bands.remove(index)}
                >
                  <Trash2Icon />
                </Button>
              </div>
              {failError && (
                <p
                  id={`${id}-fail-error`}
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {failError}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {bands.fields.length < MAX_BANDS && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() =>
            bands.append({
              letter: "",
              minPercent: "",
              point: points ? "" : "0",
              isFail: false,
            })
          }
        >
          <PlusIcon data-icon="inline-start" />
          {t("add")}
        </Button>
      )}
      <p className="text-sm text-muted-foreground">{t("resultsHint")}</p>
    </FormSheet>
  )
}
