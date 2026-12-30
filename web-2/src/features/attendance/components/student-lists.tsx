"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { parseAsInteger, parseAsString, useQueryStates } from "nuqs"

import type { StudentAttendanceRowDto } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  useAttendanceReportDefaulters,
  useAttendanceReportLateComers,
} from "~/api/generated/tenant-attendance"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { ReportExcelButton } from "~/features/reports/report-excel-button"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { downloadCsv } from "~/lib/csv"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { usePercent } from "./report-bits"

type Kind = "defaulters" | "lateComers"

/**
 * Students below a percentage (defaulters, lowest first) or late at least
 * some days (late comers, most first), over a range of the session
 * (by default its first day to today), for the school or a class or
 * section.
 */
export function StudentList({ kind }: { kind: Kind }) {
  const t = useTranslations("attendance.registers")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const percent = usePercent()
  const bn = useLocale() === "bn"
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [where, setWhere] = useQueryStates({
    session: parseAsString,
    class: parseAsString,
    section: parseAsString,
    from: parseAsString,
    to: parseAsString,
    threshold: parseAsInteger.withDefault(75),
    minLate: parseAsInteger.withDefault(3),
  })
  const session = where.session ?? current.data?.id ?? null
  const params = {
    ...(where.session && { academicYearId: where.session }),
    ...(where.class && { classId: where.class }),
    ...(where.section && { sectionId: where.section }),
    ...(where.from && { from: where.from }),
    ...(where.to && { to: where.to }),
  }
  const options = { query: { placeholderData: keepPreviousData } }
  const defaulters = useAttendanceReportDefaulters(
    { ...params, threshold: where.threshold },
    { query: { ...options.query, enabled: kind === "defaulters" } }
  )
  const late = useAttendanceReportLateComers(
    { ...params, minLate: where.minLate },
    { query: { ...options.query, enabled: kind === "lateComers" } }
  )
  const query = kind === "defaulters" ? defaulters : late
  const rows = query.data?.rows ?? []
  const nameOf = (r: StudentAttendanceRowDto) => (bn && r.nameBn) || r.name

  const exportRows = () => {
    const header = [
      t("student"),
      t("studentId"),
      t("class"),
      t("section"),
      t("roll"),
      t("days"),
      t("present"),
      t("absent"),
      t("late"),
      t("leave"),
      t("percent"),
    ]
    downloadCsv(
      `${kind === "defaulters" ? "defaulters" : "late-comers"}-${query.data?.from}-${query.data?.to}`,
      [
        header,
        ...rows.map((r) => [
          r.name,
          r.admissionNumber,
          r.className,
          r.sectionName,
          r.rollNo,
          r.days,
          r.present,
          r.absent,
          r.late,
          r.leave,
          r.percentage,
        ]),
      ]
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SessionPicker
          value={session}
          onChange={(id) =>
            void setWhere({ session: id, class: null, section: null })
          }
        />
        <ClassPicker
          value={where.class}
          onChange={(id) => void setWhere({ class: id, section: null })}
          clearable
        />
        <SectionPicker
          academicYearId={session}
          classId={where.class}
          value={where.section}
          onChange={(id) => void setWhere({ section: id })}
          clearable
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${kind}-from`}>{t("fromOptional")}</Label>
          <Input
            id={`${kind}-from`}
            type="date"
            value={where.from ?? ""}
            onChange={(e) => void setWhere({ from: e.target.value || null })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${kind}-to`}>{t("toOptional")}</Label>
          <Input
            id={`${kind}-to`}
            type="date"
            value={where.to ?? ""}
            onChange={(e) => void setWhere({ to: e.target.value || null })}
          />
        </div>
        {kind === "defaulters" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="threshold">{t("threshold")}</Label>
            <Input
              id="threshold"
              type="number"
              min={1}
              max={100}
              value={where.threshold}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (n >= 1 && n <= 100) void setWhere({ threshold: n })
              }}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-late">{t("minLate")}</Label>
            <Input
              id="min-late"
              type="number"
              min={1}
              value={where.minLate}
              onChange={(e) => {
                const n = Number(e.target.value)
                if (n >= 1) void setWhere({ minLate: n })
              }}
            />
          </div>
        )}
      </div>

      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm" aria-live="polite">
              {t(kind === "defaulters" ? "defaultersLine" : "lateLine", {
                count: rows.length,
                from: f.date(query.data.from),
                to: f.date(query.data.to),
              })}
            </p>
            {rows.length > 0 && (
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <Button variant="outline" onClick={exportRows}>
                  <DownloadIcon data-icon="inline-start" />
                  {t("export")}
                </Button>
                <ReportExcelButton
                  {...(kind === "defaulters"
                    ? {
                        report: "attendance.defaulters",
                        params: { ...params, threshold: where.threshold },
                      }
                    : {
                        report: "attendance.late-comers",
                        params: { ...params, minLate: where.minLate },
                      })}
                />
              </div>
            )}
          </div>
          {rows.length > 0 && (
            <Table>
              <caption className="sr-only">{t(`tabs.${kind}`)}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student")}</TableHead>
                  <TableHead>{t("section")}</TableHead>
                  <TableHead className="text-right">{t("days")}</TableHead>
                  <TableHead className="text-right">{t("absent")}</TableHead>
                  <TableHead className="text-right">{t("late")}</TableHead>
                  <TableHead className="text-right">{t("percent")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.enrollmentId}>
                    <TableCell>
                      <Link
                        href={`/app/students/${r.studentId}`}
                        className="flex flex-col hover:underline"
                      >
                        <span className="font-medium">{nameOf(r)}</span>
                        <span className="text-sm text-muted-foreground">
                          {r.admissionNumber}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      {t("sectionName", {
                        className: r.className,
                        section: r.sectionName,
                      })}
                      {r.rollNo && (
                        <span className="text-muted-foreground">
                          {" · "}
                          {t("rollNo", { roll: r.rollNo })}
                        </span>
                      )}
                    </TableCell>
                    {[r.days, r.absent, r.late].map((n, i) => (
                      <TableCell key={i} className="text-right tabular-nums">
                        {f.number(n)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-medium tabular-nums">
                      {percent(r.percentage)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  )
}
