"use client"

import { useTranslations } from "next-intl"

import { Badge } from "~/components/ui/badge"

/** Draft, committed or rolled back. */
export function BatchStatusBadge({ status }: { status: string }) {
  const t = useTranslations("students.promotions.statuses")
  const variant =
    status === "committed"
      ? "default"
      : status === "draft"
        ? "secondary"
        : "outline"
  return (
    <Badge variant={variant}>
      {t(status as "draft" | "committed" | "rolled_back")}
    </Badge>
  )
}
