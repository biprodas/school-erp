"use client"

import { useTranslations } from "next-intl"

import { StatusBadge } from "~/components/status-badge"
import { Badge } from "~/components/ui/badge"

import type { Stage } from "../sheets"

export function useStageLabel() {
  const t = useTranslations("exams.marks.stages")
  const status = useTranslations("status")
  return (stage: Stage) =>
    stage === "notStarted" || stage === "draft" ? t(stage) : status(stage)
}

/** Where a mark sheet stands: "Not started" and "In progress" are drafts. */
export function StageBadge({ stage }: { stage: Stage }) {
  const label = useStageLabel()
  if (stage !== "notStarted" && stage !== "draft") {
    return <StatusBadge status={stage} />
  }
  return (
    <Badge
      variant="outline"
      className={stage === "notStarted" ? "text-muted-foreground" : undefined}
    >
      {label(stage)}
    </Badge>
  )
}
