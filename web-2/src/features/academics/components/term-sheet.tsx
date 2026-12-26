"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type { AcademicYear, Term } from "~/api/generated/model"
import { termCreate, termUpdate } from "~/api/generated/tenant-terms"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { optionalNumber, termSchema, type TermForm } from "../schemas"

const formValues = (term: Term | null): TermForm => ({
  name: term?.name ?? "",
  startDate: term?.startDate ?? "",
  endDate: term?.endDate ?? "",
  sortOrder: term ? String(term.sortOrder) : "",
})

/**
 * Adds a term to `session`, or edits `term`. The date inputs are bounded
 * by the session; terms can't overlap (the server says which one).
 */
export function TermSheet({
  open,
  onOpenChange,
  session,
  term,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: AcademicYear
  term: Term | null
}) {
  const t = useTranslations("academics.terms")
  const queryClient = useQueryClient()
  const editing = term !== null

  const sheet = useMutationForm({
    schema: termSchema,
    defaultValues: formValues(term),
    submit: (values) => {
      const body = {
        name: values.name,
        startDate: values.startDate,
        endDate: values.endDate,
        sortOrder: optionalNumber(values.sortOrder),
      }
      return term
        ? termUpdate(term.id, body)
        : termCreate({ ...body, academicYearId: session.id })
    },
    messages: {
      TERM_NAME_TAKEN: t("nameTaken"),
      TERM_OVERLAP: t("overlap"),
      INVALID_DATE_RANGE: t("outsideSession"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/terms")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(term))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, term])

  const field = (name: keyof TermForm) => ({
    ...sheet.form.register(name),
    ...ariaFor(`term-${name}`, sheet.errorOf(name)),
  })
  // The session's dates bound the pickers.
  const bounds = {
    min: session.startDate ?? undefined,
    max: session.endDate ?? undefined,
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing
          ? t("editTitle", { name: term.name })
          : t("addTitle", { session: session.name })
      }
      description={t("formDescription")}
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      <FormField id="term-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="term-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="term-startDate"
          label={t("starts")}
          error={sheet.errorOf("startDate")}
        >
          <Input
            id="term-startDate"
            type="date"
            {...bounds}
            {...field("startDate")}
          />
        </FormField>
        <FormField
          id="term-endDate"
          label={t("ends")}
          error={sheet.errorOf("endDate")}
        >
          <Input
            id="term-endDate"
            type="date"
            {...bounds}
            {...field("endDate")}
          />
        </FormField>
      </div>
      <FormField
        id="term-sortOrder"
        label={t("orderOptional")}
        error={sheet.errorOf("sortOrder")}
      >
        <Input
          id="term-sortOrder"
          inputMode="numeric"
          autoComplete="off"
          {...field("sortOrder")}
        />
      </FormField>
    </FormSheet>
  )
}
