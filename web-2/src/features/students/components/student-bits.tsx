"use client"

import { useTranslations } from "next-intl"

import { StudentStatus } from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"

export const STUDENT_STATUSES = Object.values(StudentStatus)

const TONES = {
  active: "default",
  suspended: "secondary",
  transferred: "outline",
  left: "outline",
  graduated: "secondary",
  dropped_out: "destructive",
} as const satisfies Record<StudentStatus, string>

/** Active, suspended, transferred, left, graduated or dropped out. */
export function StudentStatusBadge({ status }: { status: string }) {
  const t = useTranslations("students.statuses")
  const known = status in TONES ? (status as StudentStatus) : null
  return (
    <Badge variant={known ? TONES[known] : "outline"}>
      {known ? t(known) : status}
    </Badge>
  )
}
