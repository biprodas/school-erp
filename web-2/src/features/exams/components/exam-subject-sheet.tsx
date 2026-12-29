"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { useWatch } from "react-hook-form"

import type { ExamSubjectViewDto } from "~/api/generated/model"
import { examUpdateSubject } from "~/api/generated/tenant-exams"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { MarkParts } from "~/features/academics/components/mark-parts"
import { partsTotal, type MarkPartForm } from "~/features/academics/schemas"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"

import { examSubjectSchema, type ExamSubjectForm } from "../schemas"

const text = (value: number | null | undefined) =>
  value != null ? String(value) : ""

const formValues = (subject: ExamSubjectViewDto | null): ExamSubjectForm => ({
  passMarks: text(subject?.passMarks),
  components: (subject?.components ?? []).map((c) => ({
    component: c.component as MarkPartForm["component"],
    fullMarks: String(c.fullMarks),
    passMarks: text(c.passMarks),
  })),
})

/**
 * This exam's marks for a subject: its parts, their full and pass marks,
 * and the pass mark on the total. The curriculum keeps its own; once marks
 * are entered the server refuses changes (`MARKS_EXIST`).
 */
export function ExamSubjectSheet({
  open,
  onOpenChange,
  examId,
  subject,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  examId: string
  subject: ExamSubjectViewDto | null
  className: string
}) {
  const t = useTranslations("exams.detail")
  const tc = useTranslations("academics.curriculum")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const sheet = useMutationForm({
    schema: examSubjectSchema,
    defaultValues: formValues(subject),
    submit: (values) =>
      examUpdateSubject(examId, subject!.id, {
        passMarks: values.passMarks === "" ? null : Number(values.passMarks),
        components: values.components.map((c) => ({
          component: c.component,
          fullMarks: Number(c.fullMarks),
          passMarks: c.passMarks === "" ? null : Number(c.passMarks),
        })),
      }),
    messages: {
      MARKS_EXIST: t("marksExist"),
      DUPLICATE_COMPONENT: tc("partRepeated"),
      INVALID_PASS_MARKS: tc("passAboveFull"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/exams/${examId}`)
      toast.add({ title: t("subjectSaved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(subject))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject])

  const parts = useWatch({ control: sheet.form.control, name: "components" })
  const total = partsTotal(parts ?? [])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tc("editTitle", {
        subject: subject?.classSubject?.subject?.name ?? "",
        className,
      })}
      description={t("subjectDescription")}
      form={sheet}
      submitLabel={t("save")}
    >
      <MarkParts id="es" form={sheet.form} errorOf={sheet.errorOf} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">{tc("total")}</span>
          <output className="flex h-10 items-center tabular-nums">
            {Number.isFinite(total) ? f.number(total) : "–"}
          </output>
        </div>
        <FormField
          id="es-pass"
          label={tc("passMarksOptional")}
          error={sheet.errorOf("passMarks")}
        >
          <Input
            id="es-pass"
            inputMode="numeric"
            autoComplete="off"
            {...sheet.form.register("passMarks")}
            {...ariaFor("es-pass", sheet.errorOf("passMarks"))}
          />
        </FormField>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">{t("passHint")}</p>
    </FormSheet>
  )
}
