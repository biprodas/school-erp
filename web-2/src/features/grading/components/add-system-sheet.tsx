"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { GradingTemplateDto } from "~/api/generated/model"
import {
  gradingSystemFromTemplate,
  useGradingSystemTemplates,
} from "~/api/generated/tenant-grading"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { addSystemSchema, type AddSystemForm } from "../schemas"
import { byMarks, GradeScale } from "./grade-scale"

const EMPTY: AddSystemForm = { template: "", name: "" }

/**
 * A new grading system, copied from a template: its grades and rules can
 * be changed afterwards. The school's first one becomes the default.
 */
export function AddSystemSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("grading.add")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const templates = useGradingSystemTemplates({ query: { enabled: open } })
  const sheet = useMutationForm({
    schema: addSystemSchema,
    defaultValues: EMPTY,
    submit: ({ template, name }) =>
      gradingSystemFromTemplate(template, { name }),
    messages: { GRADING_SYSTEM_EXISTS: t("nameTaken") },
    onSuccess: async (system) => {
      await invalidateApi(queryClient, "/api/grading-systems")
      toast.add({
        title: t("added", { name: system.name }),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })
  const { discard, form } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /** The template names the system, until someone types a name. */
  function choose(template: GradingTemplateDto) {
    form.setValue("template", template.code, {
      shouldDirty: true,
      shouldValidate: true,
    })
    if (!form.getFieldState("name").isDirty || !form.getValues("name")) {
      form.resetField("name", { defaultValue: template.name })
    }
  }
  const templateError = sheet.errorOf("template")

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("submit")}
    >
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend id="gs-template" className="mb-2 text-sm font-medium">
          {t("template")}
        </legend>
        {templates.isPending ? (
          <div role="status" aria-label={t("loading")}>
            <Skeleton className="h-60" />
          </div>
        ) : templates.error ? (
          <p role="alert" className="text-sm text-destructive">
            {ta(apiErrorMessage(templates.error))}
          </p>
        ) : (
          <Controller
            control={form.control}
            name="template"
            render={({ field }) => (
              <RadioGroup
                aria-labelledby="gs-template"
                value={field.value}
                onValueChange={(code) => {
                  const template = templates.data.find((x) => x.code === code)
                  if (template) choose(template)
                }}
              >
                {templates.data.map((template) => (
                  <div
                    key={template.code}
                    className="flex flex-col gap-2 rounded-lg border p-3 has-data-checked:border-primary"
                  >
                    <label className="flex items-start gap-3 text-sm">
                      <RadioGroupItem
                        value={template.code}
                        className="mt-0.5"
                      />
                      <span className="flex flex-col gap-0.5">
                        <span className="font-medium">{template.name}</span>
                        <span className="text-muted-foreground">
                          {template.description}
                        </span>
                      </span>
                    </label>
                    <GradeScale
                      label={t("scaleLabel", { name: template.name })}
                      kind={template.kind}
                      bands={byMarks(template.bands)}
                      compact
                    />
                  </div>
                ))}
              </RadioGroup>
            )}
          />
        )}
        {templateError && (
          <p role="alert" className="text-sm text-destructive">
            {templateError}
          </p>
        )}
      </fieldset>
      <FormField id="gs-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="gs-name"
          autoComplete="off"
          {...form.register("name")}
          {...ariaFor("gs-name", sheet.errorOf("name"))}
        />
      </FormField>
    </FormSheet>
  )
}
