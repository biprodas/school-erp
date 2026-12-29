"use client"

import { useQueryClient } from "@tanstack/react-query"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, type ReactNode } from "react"
import { Controller, useFieldArray, useWatch } from "react-hook-form"

import type { GradingSystem } from "~/api/generated/model"
import { gradingSystemUpdate } from "~/api/generated/tenant-grading"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  MAX_DIVISIONS,
  rulesBody,
  rulesSchema,
  rulesValues,
  type RulesForm,
} from "../schemas"

const EMPTY: RulesForm = {
  kind: "gpa",
  name: "",
  markRounding: "none",
  gpaRounding: "round",
  componentPass: true,
  failedSubjectFailsResult: true,
  failGrade: "F",
  fourthSubject: false,
  fourthThreshold: "",
  capGpa: false,
  gpaCap: "",
  grace: false,
  gracePerSubject: "",
  graceTotal: "",
  divisions: [],
}

type Switches =
  | "componentPass"
  | "failedSubjectFailsResult"
  | "fourthSubject"
  | "capGpa"
  | "grace"
type TextFields =
  | "name"
  | "failGrade"
  | "fourthThreshold"
  | "gpaCap"
  | "gracePerSubject"
  | "graceTotal"

/**
 * A system's name and rules (PRD 6.9): what fails a student, how marks and
 * GPA round, the 4th subject, the GPA cap, grace marks, and divisions on
 * percentage systems. Only the rules its kind uses are shown.
 */
export function RulesSheet({
  open,
  onOpenChange,
  system,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  system: GradingSystem | null
}) {
  "use no memo" // reads react-hook-form's mutable errors (use-mutation-form)
  const t = useTranslations("grading.rulesForm")
  const queryClient = useQueryClient()
  const values = system ? rulesValues(system) : EMPTY
  const sheet = useMutationForm({
    schema: rulesSchema,
    defaultValues: values,
    submit: (form) =>
      gradingSystemUpdate(system!.id, {
        name: form.name,
        rules: rulesBody(form),
      }),
    messages: { GRADING_SYSTEM_EXISTS: t("nameTaken") },
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/grading-systems",
        "/api/class-grading"
      )
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })
  const { discard, form, errorOf } = sheet
  useEffect(() => {
    if (open) discard(values)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, system])

  const { control } = form
  const [kind, fourthSubject, capGpa, grace] = useWatch({
    control,
    name: ["kind", "fourthSubject", "capGpa", "grace"],
  })
  const divisions = useFieldArray({ control, name: "divisions" })

  const text = (name: TextFields, label: string, numeric = false) => (
    <FormField id={`gr-${name}`} label={label} error={errorOf(name)}>
      <Input
        id={`gr-${name}`}
        inputMode={numeric ? "decimal" : undefined}
        autoComplete="off"
        {...form.register(name)}
        {...ariaFor(`gr-${name}`, errorOf(name))}
      />
    </FormField>
  )
  const toggle = (name: Switches, more?: ReactNode) => (
    <div className="flex flex-col gap-3">
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              onBlur={field.onBlur}
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t(name)}</span>
              <span className="text-muted-foreground">{t(`${name}Hint`)}</span>
            </span>
          </label>
        )}
      />
      {more && <div className="pl-7">{more}</div>}
    </div>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title", { name: system?.name ?? "" })}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      {text("name", t("name"))}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 text-sm font-semibold">{t("failing")}</legend>
        {toggle("componentPass")}
        {toggle("failedSubjectFailsResult")}
        {text("failGrade", t("failGrade"))}
      </fieldset>

      {kind === "percentage" && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-sm font-semibold">
            {t("divisions")}
          </legend>
          {divisions.fields.map((division, index) => {
            const base = `divisions.${index}` as const
            const nameError = errorOf(`${base}.name`)
            const minError = errorOf(`${base}.minPercent`)
            return (
              <div
                key={division.id}
                className="grid grid-cols-[1fr_5rem_auto] items-start gap-2"
              >
                <FormField
                  id={`gd-${index}-name`}
                  label={t("division", { n: index + 1 })}
                  error={nameError}
                >
                  <Input
                    id={`gd-${index}-name`}
                    autoComplete="off"
                    {...form.register(`${base}.name`)}
                    {...ariaFor(`gd-${index}-name`, nameError)}
                  />
                </FormField>
                <FormField
                  id={`gd-${index}-min`}
                  label={t("from")}
                  error={minError}
                >
                  <Input
                    id={`gd-${index}-min`}
                    inputMode="decimal"
                    autoComplete="off"
                    {...form.register(`${base}.minPercent`)}
                    {...ariaFor(`gd-${index}-min`, minError)}
                  />
                </FormField>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-7"
                  disabled={divisions.fields.length === 1}
                  aria-label={t("removeDivision", { n: index + 1 })}
                  onClick={() => divisions.remove(index)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            )
          })}
          {divisions.fields.length < MAX_DIVISIONS && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => divisions.append({ name: "", minPercent: "" })}
            >
              <PlusIcon data-icon="inline-start" />
              {t("addDivision")}
            </Button>
          )}
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 text-sm font-semibold">{t("extra")}</legend>
        {toggle(
          "fourthSubject",
          fourthSubject && kind !== "percentage"
            ? text("fourthThreshold", t("fourthThreshold"), true)
            : undefined
        )}
        {toggle(
          "grace",
          grace ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {text("gracePerSubject", t("gracePerSubject"), true)}
              {text("graceTotal", t("graceTotal"), true)}
            </div>
          ) : undefined
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-3 text-sm font-semibold">{t("rounding")}</legend>
        <FormField id="gr-marks" label={t("markRounding")}>
          <NativeSelect id="gr-marks" {...form.register("markRounding")}>
            {(["none", "up", "nearest"] as const).map((rule) => (
              <NativeSelectOption key={rule} value={rule}>
                {t(`markRoundings.${rule}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {kind !== "percentage" && (
          <FormField id="gr-gpa" label={t("gpaRounding")}>
            <NativeSelect id="gr-gpa" {...form.register("gpaRounding")}>
              {(["round", "truncate"] as const).map((rule) => (
                <NativeSelectOption key={rule} value={rule}>
                  {t(`gpaRoundings.${rule}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        )}
        {kind === "gpa" &&
          toggle(
            "capGpa",
            capGpa ? text("gpaCap", t("gpaCap"), true) : undefined
          )}
      </fieldset>
      <p className="text-sm text-muted-foreground">{t("resultsHint")}</p>
    </FormSheet>
  )
}
