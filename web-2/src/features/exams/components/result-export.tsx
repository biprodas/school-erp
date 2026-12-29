"use client"

import { useMutation } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import type { ResultExportDtoFormat } from "~/api/generated/model"
import { resultDefinitionExport } from "~/api/generated/tenant-results"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { toast } from "~/components/ui/toast"
import { trackJob } from "~/features/jobs/jobs"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import type { ResultsView } from "../results"

const FORMATS = ["xlsx", "pdf"] as const

/** The sheet on screen as a file, made in the background. */
export function ResultExport({
  definitionId,
  view,
  sectionId,
}: {
  definitionId: string
  view: ResultsView
  sectionId: string | null
}) {
  const t = useTranslations("exams.results")
  const ta = useTranslations("apiErrors")
  const sheet = t(`views.${view}`)
  const start = useMutation({
    mutationFn: (format: ResultExportDtoFormat) =>
      resultDefinitionExport(definitionId, {
        type: view,
        format,
        ...(sectionId && { sectionId }),
      }),
    onSuccess: (job, format) => {
      trackJob({ id: job.id, label: t(`export.${format}Label`, { sheet }) })
      toast.add({ title: t("export.started"), type: "success", timeout: 4000 })
    },
    onError: (error) =>
      toast.add({ title: ta(apiErrorMessage(error)), type: "error" }),
  })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" disabled={start.isPending} />}
      >
        <DownloadIcon data-icon="inline-start" />
        {t("export.open", { sheet })}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {FORMATS.map((format) => (
          <DropdownMenuItem key={format} onClick={() => start.mutate(format)}>
            {t(`export.${format}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
