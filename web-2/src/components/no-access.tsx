"use client"

import { LockIcon, SparklesIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"

/**
 * Why a page or list is closed: the person's role doesn't allow it
 * (`permission`), or the school's plan doesn't include it (`plan`).
 */
export function NoAccess({
  reason = "permission",
}: {
  reason?: "permission" | "plan"
}) {
  const t = useTranslations("access")
  return (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          {reason === "plan" ? <SparklesIcon /> : <LockIcon />}
        </EmptyMedia>
        <EmptyTitle>
          {reason === "plan" ? t("notInPlan") : t("noPermission")}
        </EmptyTitle>
        <EmptyDescription>
          {reason === "plan" ? t("notInPlanHint") : t("noPermissionHint")}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
