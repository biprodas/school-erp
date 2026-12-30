"use client"

import { useQueryClient } from "@tanstack/react-query"
import { PaperclipIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import {
  portalApplyLeave,
  portalAttachToLeave,
} from "~/api/generated/tenant-portal"
import { FileDrop } from "~/components/file-drop"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { portalLeaveSchema } from "~/features/attendance/schemas"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { invalidateApi } from "~/lib/api/invalidate"

/** Asks for a child's leave: the days, why, and a doctor's note or letter. */
export function PortalLeaveForm({
  studentId,
  name,
  open,
  onOpenChange,
}: {
  studentId: string
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("portal.leave")
  const queryClient = useQueryClient()
  const today = useSchoolToday()
  const [file, setFile] = useState<File | null>(null)
  const empty = { fromDate: today, toDate: "", reason: "" }

  const sheet = useMutationForm({
    schema: portalLeaveSchema,
    defaultValues: empty,
    messages: {
      LEAVE_OVERLAPS: t("errors.overlaps"),
      DATE_OUTSIDE_SESSION: t("errors.outsideSession"),
      NOT_ENROLLED: t("notEnrolled", { name }),
      ENROLLMENT_NOT_ACTIVE: t("notEnrolled", { name }),
    },
    submit: async (form) => {
      const leave = await portalApplyLeave(studentId, {
        fromDate: form.fromDate,
        ...(form.toDate && { toDate: form.toDate }),
        reason: form.reason,
      })
      if (!file) return { fileLost: false }
      // The request is in by now: sending it again would be refused as
      // overlapping, so a failed file is told apart and added from the list.
      try {
        await portalAttachToLeave(studentId, leave.id, { file })
        return { fileLost: false }
      } catch {
        return { fileLost: true }
      }
    },
    onSuccess: async ({ fileLost }) => {
      close(false)
      sheet.form.reset(empty)
      toast.add(
        fileLost
          ? { title: t("sentWithoutFile"), type: "error", timeout: 10_000 }
          : { title: t("sent"), type: "success", timeout: 5000 }
      )
      await invalidateApi(
        queryClient,
        `/api/portal/children/${studentId}/leave`
      )
    },
  })

  /** Closing forgets the chosen file. */
  const close = (next: boolean) => {
    if (!next) setFile(null)
    onOpenChange(next)
  }

  const { register } = sheet.form
  return (
    <FormSheet
      open={open}
      onOpenChange={close}
      title={t("formTitle", { name })}
      description={t("formDescription")}
      form={sheet}
      submitLabel={t("send")}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="leave-from"
          label={t("from")}
          error={sheet.errorOf("fromDate")}
        >
          <Input
            id="leave-from"
            type="date"
            {...register("fromDate")}
            {...ariaFor("leave-from", sheet.errorOf("fromDate"))}
          />
        </FormField>
        <FormField
          id="leave-to"
          label={t("to")}
          error={sheet.errorOf("toDate")}
        >
          <Input
            id="leave-to"
            type="date"
            {...register("toDate")}
            {...ariaFor("leave-to", sheet.errorOf("toDate"))}
          />
        </FormField>
      </div>
      <FormField
        id="leave-reason"
        label={t("reason")}
        error={sheet.errorOf("reason")}
      >
        <Textarea
          id="leave-reason"
          rows={4}
          {...register("reason")}
          {...ariaFor("leave-reason", sheet.errorOf("reason"))}
        />
      </FormField>
      {file ? (
        <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <PaperclipIcon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("removeFile", { name: file.name })}
            disabled={sheet.pending}
            onClick={() => setFile(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <FileDrop
          purpose="attachment"
          label={t("fileOptional")}
          disabled={sheet.pending}
          onFile={setFile}
        />
      )}
    </FormSheet>
  )
}
