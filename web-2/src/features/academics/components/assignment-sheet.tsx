"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"
import { z } from "zod/mini"

import type { ClassTeacher, SubjectTeacher } from "~/api/generated/model"
import {
  classTeacherChange,
  classTeacherCreate,
  classTeacherEnd,
} from "~/api/generated/tenant-class-teachers"
import {
  subjectTeacherChange,
  subjectTeacherCreate,
  subjectTeacherEnd,
} from "~/api/generated/tenant-subject-teachers"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { EmployeePicker } from "~/features/pickers/pickers"
import { invalidateApi } from "~/lib/api/invalidate"
import type { FieldMessage } from "~/lib/forms/form-state"

/** What the sheet does; the section (and subject) come with it. */
export type AssignmentAction =
  | { kind: "assignClass"; sectionId: string }
  | {
      kind: "assignSubject"
      sectionId: string
      classSubjectId: string
      subject: string
    }
  | { kind: "handover"; row: ClassTeacher | SubjectTeacher; subject?: string }
  | { kind: "end"; row: ClassTeacher | SubjectTeacher; subject?: string }

const isClassRow = (row: ClassTeacher | SubjectTeacher): row is ClassTeacher =>
  "isPrimary" in row

const message = (key: FieldMessage) => ({ error: key })

const schemaFor = (needsTeacher: boolean) =>
  z.object({
    employeeId: needsTeacher
      ? z.string().check(z.minLength(1, message("required")))
      : z.string(),
    date: z
      .string()
      .check(z.regex(/^(\d{4}-\d{2}-\d{2})?$/, message("invalidDate"))),
    isPrimary: z.boolean(),
  })

type AssignmentForm = z.input<ReturnType<typeof schemaFor>>

const EMPTY: AssignmentForm = { employeeId: "", date: "", isPrimary: true }

/**
 * Assigns a class or subject teacher to a section, hands a current
 * assignment to someone else from a date, or ends it. Changes never
 * rewrite the past: a handover ends the old row and opens a new one.
 */
export function AssignmentSheet({
  action,
  onClose,
  sectionName,
}: {
  action: AssignmentAction | null
  onClose: () => void
  /** "Class 6 – A", for titles. */
  sectionName: string
}) {
  const t = useTranslations("academics.teachers")
  const queryClient = useQueryClient()
  const open = action !== null
  const kind = action?.kind ?? "assignClass"
  const needsTeacher = kind !== "end"
  const classRow =
    action && "row" in action ? isClassRow(action.row) : kind === "assignClass"

  const sheet = useMutationForm({
    schema: schemaFor(needsTeacher),
    defaultValues: EMPTY,
    submit: async ({ employeeId, date, isPrimary }) => {
      const on = date || undefined
      if (!action) return
      switch (action.kind) {
        case "assignClass":
          return classTeacherCreate({
            sectionId: action.sectionId,
            employeeId,
            isPrimary,
            effectiveFrom: on,
          })
        case "assignSubject":
          return subjectTeacherCreate({
            sectionId: action.sectionId,
            classSubjectId: action.classSubjectId,
            employeeId,
            effectiveFrom: on,
          })
        case "handover":
          return isClassRow(action.row)
            ? classTeacherChange(action.row.id, {
                employeeId,
                effectiveFrom: on,
                isPrimary: action.row.isPrimary,
              })
            : subjectTeacherChange(action.row.id, {
                employeeId,
                effectiveFrom: on,
              })
        case "end":
          return isClassRow(action.row)
            ? classTeacherEnd(action.row.id, { effectiveTo: on })
            : subjectTeacherEnd(action.row.id, { effectiveTo: on })
      }
    },
    messages: {
      ASSIGNMENT_EXISTS: t("alreadyAssigned"),
      EMPLOYEE_NOT_ACTIVE: t("notActive"),
      INVALID_EFFECTIVE_DATE: t("dateOutside"),
      ASSIGNMENT_ENDED: t("alreadyEnded"),
    },
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/class-teachers",
        "/api/subject-teachers"
      )
      toast.add({ title: t(`done.${kind}`), type: "success", timeout: 4000 })
      onClose()
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action])

  const { register, control } = sheet.form
  const subject =
    action && "subject" in action && action.subject ? action.subject : null
  const current =
    action && "row" in action ? (action.row.employee?.fullName ?? "") : ""
  const title =
    kind === "assignClass"
      ? t("assignClassTitle", { section: sectionName })
      : kind === "assignSubject"
        ? t("assignSubjectTitle", {
            subject: subject ?? "",
            section: sectionName,
          })
        : kind === "handover"
          ? t("handoverTitle", { name: current })
          : t("endTitle", { name: current })
  const description =
    kind === "handover"
      ? t("handoverDescription", {
          role: subject ?? t("classTeacher"),
          section: sectionName,
        })
      : kind === "end"
        ? t("endDescription")
        : t("assignDescription")
  const dateLabel =
    kind === "end"
      ? t("lastDay")
      : kind === "handover"
        ? t("handoverFrom")
        : t("startsOptional")
  const dateHint =
    kind === "end" || kind === "handover"
      ? t("todayIfEmpty")
      : t("sessionStartIfEmpty")

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      description={description}
      form={sheet}
      submitLabel={t(`submit.${kind}`)}
    >
      {needsTeacher && (
        <Controller
          control={control}
          name="employeeId"
          render={({ field }) => (
            <EmployeePicker
              label={kind === "handover" ? t("newTeacher") : t("teacher")}
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? "")}
              error={sheet.errorOf("employeeId")}
            />
          )}
        />
      )}
      <FormField
        id="assignment-date"
        label={dateLabel}
        error={sheet.errorOf("date")}
      >
        <Input
          id="assignment-date"
          type="date"
          {...register("date")}
          {...ariaFor("assignment-date", sheet.errorOf("date"))}
        />
      </FormField>
      <p className="-mt-2 text-sm text-muted-foreground">{dateHint}</p>
      {kind === "assignClass" && classRow && (
        <Controller
          control={control}
          name="isPrimary"
          render={({ field }) => (
            <label className="flex items-start justify-between gap-4 text-sm">
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{t("primary")}</span>
                <span className="text-muted-foreground">
                  {t("primaryHint")}
                </span>
              </span>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                onBlur={field.onBlur}
              />
            </label>
          )}
        />
      )}
    </FormSheet>
  )
}
