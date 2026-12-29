"use client"

import { useTranslations } from "next-intl"

import { StatusBadge } from "~/components/status-badge"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import type { Phase } from "../results"

/** Where a result stands, in one word or two. */
export function PhaseBadge({ phase }: { phase: Phase }) {
  const t = useTranslations("exams.results.phases")
  if (phase === "published") return <StatusBadge status="published" />
  return (
    <Badge
      variant={
        phase === "changed"
          ? "destructive"
          : phase === "ready"
            ? "secondary"
            : "outline"
      }
    >
      {t(phase)}
    </Badge>
  )
}

export function Problem({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => void
}) {
  const t = useTranslations("exams.results")
  const ta = useTranslations("apiErrors")
  return (
    <div role="alert" className="flex flex-col items-start gap-2 text-sm">
      <p>{ta(apiErrorMessage(error))}</p>
      <Button variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  )
}

export const Note = ({ children }: { children: string }) => (
  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
    {children}
  </p>
)

export function Loading() {
  const t = useTranslations("exams.results")
  return (
    <div role="status" aria-label={t("loading")}>
      <Skeleton className="h-48" />
    </div>
  )
}
