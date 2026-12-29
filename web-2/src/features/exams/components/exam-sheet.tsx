"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { AcademicYear, Exam } from "~/api/generated/model"
import {
  examCreate,
  examUpdate,
  useExamTypeFindAll,
} from "~/api/generated/tenant-exams"
import { useTermFindAll } from "~/api/generated/tenant-terms"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"

import { examSchema, weightValue, type ExamForm } from "../schemas"

const formValues = (exam: Exam | null): ExamForm => ({
  name: exam?.name ?? "",
  examTypeId: exam?.examTypeId ?? "",
  termId: exam?.termId ?? "",
  weight: String(exam?.weight ?? 100),
  startDate: exam?.startDate ?? "",
  endDate: exam?.endDate ?? "",
})

/**
 * Adds an exam to `session`, or edits `exam`: its type (which suggests the
 * name and weight), term, dates and weight in combined results.
 */
export function ExamSheet({
  open,
  onOpenChange,
  session,
  exam,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: Pick<AcademicYear, "id" | "name" | "startDate" | "endDate">
  exam: Exam | null
  /** After adding one, e.g. to open it and choose its classes. */
  onCreated?: (exam: Exam) => void
}) {
  const t = useTranslations("exams.list")
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const types = useExamTypeFindAll({ query: { enabled: open } })
  const terms = useTermFindAll(
    { academicYearId: session.id, limit: 100 },
    {
      query: {
        enabled: open && allows(permissions, { permission: "terms:read" }),
      },
    }
  )

  const sheet = useMutationForm({
    schema: examSchema,
    defaultValues: formValues(exam),
    submit: (values) => {
      const body = {
        name: values.name,
        examTypeId: values.examTypeId || null,
        termId: values.termId || null,
        weight: weightValue(values.weight),
        startDate: values.startDate || null,
        endDate: values.endDate || null,
      }
      return exam
        ? examUpdate(exam.id, body)
        : examCreate({ ...body, academicYearId: session.id })
    },
    messages: {
      EXAM_EXISTS: t("nameTaken"),
      DATE_OUTSIDE_SESSION: t("outsideSession"),
      INVALID_DATE_RANGE: t("endBeforeStart"),
    },
    onSuccess: async (saved) => {
      await invalidateApi(queryClient, "/api/exams")
      toast.add({
        title: exam ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
      if (!exam) onCreated?.(saved)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(exam))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exam])

  const { register, control, setValue, getValues, getFieldState } = sheet.form
  const field = (name: keyof ExamForm) => ({
    ...register(name),
    ...ariaFor(`exam-${name}`, sheet.errorOf(name)),
  })

  /** A type fills in its usual weight, and its name while there is none. */
  function chooseType(id: string) {
    const type = types.data?.find((item) => item.id === id)
    if (!type || exam) return
    if (!getFieldState("weight").isTouched) {
      setValue("weight", String(type.defaultWeight), { shouldValidate: true })
    }
    if (!getValues("name").trim()) {
      setValue("name", type.name, { shouldValidate: true })
    }
  }

  const dates = {
    type: "date",
    min: session.startDate ?? undefined,
    max: session.endDate ?? undefined,
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={exam ? t("editTitle", { name: exam.name }) : t("add")}
      description={t("formDescription", { session: session.name })}
      form={sheet}
      submitLabel={exam ? t("save") : t("addConfirm")}
    >
      <FormField id="exam-examTypeId" label={t("typeOptional")}>
        <Controller
          control={control}
          name="examTypeId"
          render={({ field: f }) => (
            <NativeSelect
              id="exam-examTypeId"
              ref={f.ref}
              value={f.value}
              onBlur={f.onBlur}
              onChange={(event) => {
                f.onChange(event.target.value)
                chooseType(event.target.value)
              }}
            >
              <NativeSelectOption value="">{t("noType")}</NativeSelectOption>
              {(types.data ?? []).map((type) => (
                <NativeSelectOption key={type.id} value={type.id}>
                  {type.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        />
      </FormField>
      <FormField id="exam-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="exam-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <FormField id="exam-termId" label={t("termOptional")}>
        <FormSelect id="exam-termId" control={control} name="termId">
          <NativeSelectOption value="">{t("noTerm")}</NativeSelectOption>
          {(terms.data?.items ?? []).map((term) => (
            <NativeSelectOption key={term.id} value={term.id}>
              {term.name}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="exam-startDate"
          label={t("startOptional")}
          error={sheet.errorOf("startDate")}
        >
          <Input id="exam-startDate" {...dates} {...field("startDate")} />
        </FormField>
        <FormField
          id="exam-endDate"
          label={t("endOptional")}
          error={sheet.errorOf("endDate")}
        >
          <Input id="exam-endDate" {...dates} {...field("endDate")} />
        </FormField>
      </div>
      <FormField
        id="exam-weight"
        label={t("weightLabel")}
        error={sheet.errorOf("weight")}
      >
        <Input
          id="exam-weight"
          inputMode="decimal"
          autoComplete="off"
          {...field("weight")}
        />
      </FormField>
      <p className="-mt-2 text-sm text-muted-foreground">{t("weightHint")}</p>
    </FormSheet>
  )
}
