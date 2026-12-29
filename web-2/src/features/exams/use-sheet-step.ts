"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"

import type { MarkSheetAction } from "~/api/generated/model"
import {
  markSheetApproveMany,
  markSheetReopen,
  markSheetSubmit,
  markSheetVerify,
} from "~/api/generated/tenant-exams"
import { toast } from "~/components/ui/toast"
import { dashboardKeys } from "~/features/dashboard/api"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

export interface SheetStep {
  action: MarkSheetAction
  /** Several only when approving. */
  sheetIds: string[]
  /** Reopening asks why. */
  reason?: string
}

/** Takes a workflow step, then refreshes everything that shows it. */
export function useSheetStep(examId: string, onDone: () => void) {
  const t = useTranslations("exams.marks.workflow")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const refresh = () =>
    invalidateApi(
      queryClient,
      "/api/mark-sheets",
      `/api/exams/${examId}`,
      "/api/result-definitions"
    ).then(() =>
      // The teacher's pending marks.
      queryClient.invalidateQueries({ queryKey: dashboardKeys.teacher })
    )

  const step = useMutation({
    mutationFn: async ({ action, sheetIds, reason }: SheetStep) => {
      const [id] = sheetIds
      if (action === "submit") await markSheetSubmit(id)
      else if (action === "verify") await markSheetVerify(id)
      else if (action === "approve") {
        await markSheetApproveMany({ markSheetIds: sheetIds })
      } else await markSheetReopen(id, { reason: reason ?? "" })
    },
    onSuccess: async (_, { action, sheetIds }) => {
      await refresh()
      toast.add({
        title: t(`done.${action}`, { count: sheetIds.length }),
        type: "success",
        timeout: 4000,
      })
      onDone()
    },
    // Someone else moved the sheet on: show where it is now.
    onError: (error) => {
      if (isApiError(error) && error.status === 409) void refresh()
    },
  })

  const { error } = step
  return {
    run: step.mutate,
    reset: step.reset,
    pending: step.isPending,
    error: !error
      ? null
      : !isApiError(error) || error.status !== 409
        ? ta(apiErrorMessage(error))
        : error.code === "MARKS_INCOMPLETE"
          ? t("incomplete")
          : t("changed"),
  }
}
