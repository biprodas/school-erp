"use client"

import { useTranslations } from "next-intl"

import { OrganizationStatus } from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"

const TONES: Record<
  OrganizationStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  active: "default",
  trial: "secondary",
  pending: "outline",
  past_due: "destructive",
  inactive: "outline",
  suspended: "destructive",
  archived: "outline",
}

export const SCHOOL_STATUSES = Object.values(OrganizationStatus)

export function SchoolStatus({ status }: { status: OrganizationStatus }) {
  const t = useTranslations("admin.schools.statuses")
  return <Badge variant={TONES[status]}>{t(status)}</Badge>
}
