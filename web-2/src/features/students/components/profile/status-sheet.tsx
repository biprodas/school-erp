"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type { StudentStatus } from "~/api/generated/model"
import { studentStatusChange } from "~/api/generated/tenant-students"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  CLOSING_STATUSES,
  STATUS_TRANSITIONS,
  statusChangeSchema,
  type StatusChangeForm,
} from "../../profile-schemas"

const EMPTY: StatusChangeForm = { status: "", effectiveDate: "", reason: "" }

/** The statuses a student in `status` may move to. */
export const nextStatuses = (status: string): readonly StudentStatus[] =>
  STATUS_TRANSITIONS[status as StudentStatus] ?? []

/**
 * Suspend, transfer out, leave, graduate, drop out or re-admit, offering
 * only the moves the API allows from the current status. Leaving closes
 * the student's class in the current session, so it says so and asks for
 * a date and a reason.
 */
export function StatusSheet({
  open,
  onOpenChange,
  studentId,
  name,
  status,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  name: string
  status: string
  /** The current class, if enrolled this session. */
  className: string | null
}) {
  const t = useTranslations("students.profile")
  const ts = useTranslations("students.statuses")
  const queryClient = useQueryClient()
  const options = nextStatuses(status)

  const sheet = useMutationForm({
    schema: statusChangeSchema,
    defaultValues: EMPTY,
    submit: (form) =>
      studentStatusChange(studentId, {
        status: form.status as StudentStatus,
        effectiveDate: form.effectiveDate || undefined,
        reason: form.reason || undefined,
      }),
    messages: {
      INVALID_STATUS_TRANSITION: t("statusNotAllowed"),
      PLAN_LIMIT_REACHED: t("statusPlanLimit"),
    },
    onSuccess: async (student) => {
      await invalidateApi(queryClient, "/api/students")
      toast.add({
        title: t("statusChanged", { status: ts(student.status) }),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control, watch } = sheet.form
  const chosen = watch("status") as StudentStatus | ""
  const closes = chosen !== "" && CLOSING_STATUSES.includes(chosen)

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("changeStatusOf", { name })}
      description={t("statusNow", { status: ts(status as StudentStatus) })}
      form={sheet}
      submitLabel={t("changeStatus")}
    >
      <FormField
        id="status-to"
        label={t("newStatus")}
        error={sheet.errorOf("status")}
      >
        <FormSelect
          id="status-to"
          control={control}
          name="status"
          {...ariaFor("status-to", sheet.errorOf("status"))}
        >
          <NativeSelectOption value="">{t("chooseStatus")}</NativeSelectOption>
          {options.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {s === "active" ? t("readmit") : ts(s)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {closes && (
        <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
          {className
            ? t("statusClosesClass", { className })
            : t("statusLeaves")}
        </p>
      )}
      {chosen === "active" && (
        <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
          {t("readmitHint")}
        </p>
      )}
      <FormField
        id="status-date"
        label={t("effectiveDateOptional")}
        error={sheet.errorOf("effectiveDate")}
      >
        <Input id="status-date" type="date" {...register("effectiveDate")} />
      </FormField>
      <FormField
        id="status-reason"
        label={chosen === "active" ? t("reasonOptional") : t("reason")}
        error={sheet.errorOf("reason")}
      >
        <Textarea
          id="status-reason"
          rows={3}
          {...register("reason")}
          {...ariaFor("status-reason", sheet.errorOf("reason"))}
        />
      </FormField>
    </FormSheet>
  )
}
