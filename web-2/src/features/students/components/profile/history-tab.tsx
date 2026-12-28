"use client"

import { ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import type { StudentOverviewDto } from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { StudentStatusBadge } from "../student-bits"
import { Panel } from "./profile-bits"

/** Enrollments, newest session first, and every status change. */
export function HistoryTab({ overview }: { overview: StudentOverviewDto }) {
  const t = useTranslations("students.profile")
  const f = useSchoolFormat()

  return (
    <div className="flex flex-col gap-6">
      <Panel id="enrollments-heading" title={t("enrollments")}>
        {overview.enrollments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("notEnrolled")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("session")}</TableHead>
                <TableHead>{t("class")}</TableHead>
                <TableHead>{t("rollLabel")}</TableHead>
                <TableHead>{t("enrollmentStatus")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.enrollments.map((enrollment) => (
                <TableRow key={enrollment.id}>
                  <TableCell>{enrollment.academicYear?.name}</TableCell>
                  <TableCell>
                    {t("placement", {
                      className: enrollment.schoolClass?.name ?? "",
                      section: enrollment.section?.name ?? "",
                    })}
                  </TableCell>
                  <TableCell>{enrollment.rollNo ?? "—"}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        enrollment.status === "active" ? "default" : "outline"
                      }
                    >
                      {t(`enrollmentStatuses.${enrollment.status}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <Panel id="status-history-heading" title={t("statusHistory")}>
        {overview.statusHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("noStatusChanges")}
          </p>
        ) : (
          <ol className="flex flex-col gap-3">
            {overview.statusHistory.map((change) => (
              <li key={change.id} className="flex flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">
                    {f.date(change.effectiveDate)}
                  </span>
                  <StudentStatusBadge status={change.fromStatus} />
                  <ArrowRightIcon aria-hidden className="size-4" />
                  <span className="sr-only">{t("changedTo")}</span>
                  <StudentStatusBadge status={change.toStatus} />
                </p>
                {change.reason && <p className="text-sm">{change.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}
