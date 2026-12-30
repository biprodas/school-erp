"use client"

import {
  CalendarCheckIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  CoinsIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import type messages from "../../../messages/en.json"
import { NoAccess } from "~/components/no-access"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"

type Copy = (typeof messages)["reports"]

interface Group {
  id: keyof Copy["groups"]
  icon: LucideIcon
  /** The key of the endpoints behind every report of the group. */
  permission: string
  reports: { id: keyof Copy["items"]; href: string }[]
}

/** The Phase 1a report set (PRD 6.22), each on the screen that has it. */
export const REPORT_GROUPS: Group[] = [
  {
    id: "attendance",
    icon: CalendarCheckIcon,
    permission: "attendance:read",
    reports: [
      { id: "dailySummary", href: "/app/attendance/registers" },
      { id: "monthlyRegister", href: "/app/attendance/registers?tab=monthly" },
      { id: "lowAttendance", href: "/app/attendance/registers?tab=defaulters" },
      { id: "lateComers", href: "/app/attendance/registers?tab=lateComers" },
    ],
  },
  {
    id: "fees",
    icon: CoinsIcon,
    permission: "fees:read",
    reports: [
      { id: "dues", href: "/app/fees/reports" },
      { id: "demand", href: "/app/fees/reports?report=demand" },
      { id: "daily", href: "/app/fees/reports?report=daily" },
      { id: "heads", href: "/app/fees/reports?report=heads" },
      { id: "discounts", href: "/app/fees/reports?report=discounts" },
    ],
  },
  {
    id: "exams",
    icon: ClipboardListIcon,
    permission: "results:read",
    reports: [
      { id: "tabulation", href: "/app/exams/results?view=tabulation" },
      { id: "merit", href: "/app/exams/results?view=merit" },
      { id: "failed", href: "/app/exams/results?view=failed" },
      { id: "analysis", href: "/app/exams/results?view=analysis" },
    ],
  },
  {
    id: "students",
    icon: UsersIcon,
    permission: "students:read",
    reports: [{ id: "students", href: "/app/students" }],
  },
]

/** `/app/reports` (PRD 6.22): the standard reports the user may open. */
export function ReportsHub() {
  const t = useTranslations("reports")
  const permissions = usePermissions()
  const groups = REPORT_GROUPS.filter((g) => can(permissions, g.permission))
  if (groups.length === 0) return <NoAccess />

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {groups.map(({ id, icon: Icon, reports }) => (
        <section
          key={id}
          aria-labelledby={`reports-${id}`}
          className="overflow-hidden rounded-xl border bg-card"
        >
          <div className="flex flex-col gap-1 border-b p-4">
            <h2
              id={`reports-${id}`}
              className="flex items-center gap-2 font-medium"
            >
              <Icon aria-hidden className="size-5 text-primary" />
              {t(`groups.${id}`)}
            </h2>
            {id === "exams" && (
              <p className="text-sm text-muted-foreground">
                {t("chooseResult")}
              </p>
            )}
          </div>
          <ul className="divide-y">
            {reports.map((report) => (
              <li key={report.id}>
                <Link
                  href={report.href}
                  className="flex items-center gap-3 p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset"
                >
                  <span className="flex min-w-0 grow flex-col gap-0.5">
                    <span>{t(`items.${report.id}.title`)}</span>
                    <span className="text-sm text-muted-foreground">
                      {t(`items.${report.id}.about`)}
                    </span>
                  </span>
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
