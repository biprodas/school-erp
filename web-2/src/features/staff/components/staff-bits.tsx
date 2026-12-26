"use client"

import { useTranslations } from "next-intl"

import type { Employee } from "~/api/generated/model"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import { Badge } from "~/components/ui/badge"

import { EMPLOYEE_STATUSES } from "../schemas"

const TONES = {
  active: "default",
  on_leave: "secondary",
  inactive: "outline",
  terminated: "destructive",
} as const satisfies Record<(typeof EMPLOYEE_STATUSES)[number], string>

const initials = (employee: Pick<Employee, "firstName" | "lastName">) =>
  [employee.firstName, employee.lastName]
    .map((part) => part?.trim()[0] ?? "")
    .join("")
    .toUpperCase()

/** A staff member's photo, or their initials until there is one. */
export function StaffAvatar({
  employee,
  photoUrl,
  size = "default",
}: {
  employee: Pick<Employee, "firstName" | "lastName">
  photoUrl?: string | null
  size?: "sm" | "default" | "lg"
}) {
  return (
    <Avatar size={size} className={size === "lg" ? "size-20" : undefined}>
      {photoUrl && <AvatarImage src={photoUrl} alt="" />}
      <AvatarFallback>{initials(employee)}</AvatarFallback>
    </Avatar>
  )
}

/** Active, on leave, inactive or terminated. */
export function EmployeeStatusBadge({ status }: { status: string }) {
  const t = useTranslations("staff.directory.statuses")
  const known = status in TONES ? (status as keyof typeof TONES) : null
  return (
    <Badge variant={known ? TONES[known] : "outline"}>
      {known ? t(known) : status}
    </Badge>
  )
}
