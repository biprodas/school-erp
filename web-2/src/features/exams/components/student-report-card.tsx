"use client"

import { useMutation } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import type { ResultViewDto } from "~/api/generated/model"
import { resultReportCard } from "~/api/generated/tenant-results"
import { useLeaveGuard } from "~/components/forms/unsaved-changes"
import { Button } from "~/components/ui/button"
import { toast } from "~/components/ui/toast"
import { useHasModule } from "~/features/access/module-gate"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { downloadJobFile } from "~/features/jobs/jobs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/** The user may make report cards, and the school's plan has them. */
export function useMayPrintCards() {
  const permissions = usePermissions()
  const inPlan = useHasModule("report_cards")
  return !!inPlan && allows(permissions, { permission: "report_cards:print" })
}

/** The student's last report card, or where to make one. */
export function StudentReportCard({
  result,
  cardsHref,
}: {
  result: ResultViewDto
  cardsHref: string
}) {
  const t = useTranslations("exams.results.card")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const guard = useLeaveGuard()
  const mayPrint = useMayPrintCards()
  const { reportCardAt, reportCardOutdated } = result
  const download = useMutation({
    mutationFn: () => resultReportCard(result.id),
    onSuccess: ({ url }) => downloadJobFile(url),
    onError: (error) =>
      toast.add({ title: ta(apiErrorMessage(error)), type: "error" }),
  })
  if (!reportCardAt && !mayPrint) return null

  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{t("title")}</h3>
        <p className="text-muted-foreground">
          {reportCardAt ? t("made", { date: f.date(reportCardAt) }) : t("none")}
        </p>
        {reportCardOutdated && <p>{t("outdated")}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {reportCardAt && (
          <Button
            variant="outline"
            size="sm"
            focusableWhenDisabled
            disabled={download.isPending}
            onClick={() => download.mutate()}
          >
            <DownloadIcon data-icon="inline-start" />
            {t("download")}
          </Button>
        )}
        {mayPrint && (!reportCardAt || reportCardOutdated) && (
          <Link
            href={cardsHref}
            className="underline underline-offset-4"
            onNavigate={(event) => guard(event, cardsHref)}
          >
            {t("make")}
          </Link>
        )}
      </div>
    </div>
  )
}
