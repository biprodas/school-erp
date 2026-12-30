"use client"

import { useMutation } from "@tanstack/react-query"
import { FileSpreadsheetIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import type { ReportExportDtoReport } from "~/api/generated/model"
import { reportExportStart } from "~/api/generated/tenant-dashboards"
import { Button } from "~/components/ui/button"
import { toast } from "~/components/ui/toast"
import { trackJob } from "~/features/jobs/jobs"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/** Message keys for the reports (keys can't hold a dot). */
const LABEL = {
  "fees.dues": "feesDues",
  "fees.defaulters": "feesDefaulters",
  "attendance.defaulters": "attendanceDefaulters",
  "attendance.late-comers": "attendanceLateComers",
} as const satisfies Record<ReportExportDtoReport, string>

/**
 * A report as Excel, made in the background: the shell says when it is
 * ready. `params` are the filters on screen.
 */
export function ReportExcelButton({
  report,
  params,
}: {
  report: ReportExportDtoReport
  params: Record<string, string | number>
}) {
  const t = useTranslations("reports.excel")
  const ta = useTranslations("apiErrors")
  const start = useMutation({
    mutationFn: () => reportExportStart({ report, params }),
    onSuccess: (job) => {
      trackJob({ id: job.id, label: t(`labels.${LABEL[report]}`) })
      toast.add({ title: t("started"), type: "success", timeout: 4000 })
    },
    onError: (error) =>
      toast.add({
        title: ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })
  return (
    <Button
      variant="outline"
      disabled={start.isPending}
      onClick={() => start.mutate()}
    >
      <FileSpreadsheetIcon data-icon="inline-start" />
      {t("action")}
    </Button>
  )
}
