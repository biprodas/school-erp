"use client"

import { DownloadIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { Fragment } from "react"

import type { DailySummaryDto } from "~/api/generated/model"
import { useAttendanceReportDaily } from "~/api/generated/tenant-attendance"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { downloadCsv } from "~/lib/csv"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { MonthlyRegister } from "./monthly-register"
import { usePercent } from "./report-bits"
import { StudentList } from "./student-lists"

const TABS = ["daily", "monthly", "defaulters", "lateComers"] as const
type Tab = (typeof TABS)[number]

/**
 * `/app/attendance/registers` (PRD 6.7): attendance reports, limited to
 * the user's sections. The day's summary by class and section, a
 * section's monthly register (the grid, and the paper layout as a PDF),
 * students below a percentage, and students often late. Each table can
 * be downloaded as CSV.
 */
export function Registers() {
  const t = useTranslations("attendance.registers")
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("daily")
  )

  return (
    <Tabs value={tab} onValueChange={(value) => void setTab(value as Tab)}>
      <TabsList
        variant="line"
        aria-label={t("tabsLabel")}
        className="w-full justify-start overflow-x-auto"
      >
        {TABS.map((name) => (
          <TabsTrigger key={name} value={name} className="flex-none">
            {t(`tabs.${name}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="daily" className="pt-4">
        {tab === "daily" && <DailySummary />}
      </TabsContent>
      <TabsContent value="monthly" className="pt-4">
        {tab === "monthly" && <MonthlyRegister />}
      </TabsContent>
      <TabsContent value="defaulters" className="pt-4">
        {tab === "defaulters" && <StudentList kind="defaulters" />}
      </TabsContent>
      <TabsContent value="lateComers" className="pt-4">
        {tab === "lateComers" && <StudentList kind="lateComers" />}
      </TabsContent>
    </Tabs>
  )
}

function DailySummary() {
  const t = useTranslations("attendance.registers")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const percent = usePercent()
  const today = useSchoolToday()
  const [dateParam, setDate] = useQueryState("date", parseAsString)
  const date = dateParam ?? today
  const query = useAttendanceReportDaily({ date })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="daily-date">{t("day")}</Label>
          <Input
            id="daily-date"
            type="date"
            className="w-44"
            value={date}
            max={today}
            onChange={(event) => {
              const next = event.target.value
              void setDate(!next || next === today ? null : next)
            }}
          />
        </div>
        {query.data && query.data.classes.length > 0 && (
          <Button
            variant="outline"
            className="sm:ml-auto"
            onClick={() => exportDaily(query.data, t)}
          >
            <DownloadIcon data-icon="inline-start" />
            {t("export")}
          </Button>
        )}
      </div>

      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : query.data.classes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noSections")}</p>
      ) : (
        <>
          <p className="text-sm">
            {query.data.weekend
              ? t("weekend")
              : t("schoolLine", {
                  percent: percent(query.data.school.percentage),
                  submitted: f.number(query.data.school.submitted),
                  sections: f.number(query.data.school.sections),
                })}
          </p>
          <Table>
            <caption className="sr-only">
              {t("dailyCaption", { date: f.date(query.data.date) })}
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("section")}</TableHead>
                <TableHead className="text-right">{t("enrolled")}</TableHead>
                <TableHead className="text-right">{t("present")}</TableHead>
                <TableHead className="text-right">{t("absent")}</TableHead>
                <TableHead className="text-right">{t("late")}</TableHead>
                <TableHead className="text-right">{t("leave")}</TableHead>
                <TableHead className="text-right">{t("percent")}</TableHead>
                <TableHead>{t("register")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.classes.map((c) => (
                <Fragment key={c.classId}>
                  <TableRow className="bg-muted/50 font-medium">
                    <TableCell>{c.className}</TableCell>
                    <Counts row={c} enrolled={c.enrolled} />
                    <TableCell className="text-muted-foreground">
                      {t("sectionsTaken", {
                        submitted: f.number(c.submitted),
                        sections: f.number(c.sections.length),
                      })}
                    </TableCell>
                  </TableRow>
                  {c.sections.map((s) => (
                    <TableRow key={s.sectionId}>
                      <TableCell className="pl-6">
                        {t("sectionName", {
                          className: c.className,
                          section: s.sectionName,
                        })}
                      </TableCell>
                      <Counts row={s} enrolled={s.enrolled} />
                      <TableCell
                        className={cn(
                          !s.submitted && !s.holiday && "text-destructive"
                        )}
                      >
                        {s.submitted
                          ? t("taken")
                          : (s.holiday ?? t("notTaken"))}
                      </TableCell>
                    </TableRow>
                  ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  )
}

/** Enrolled, the day's counts and percentage, as table cells. */
function Counts({
  row,
  enrolled,
}: {
  row: {
    present: number
    absent: number
    late: number
    leave: number
    percentage: number | null
  }
  enrolled: number
}) {
  const f = useSchoolFormat()
  const percent = usePercent()
  return (
    <>
      {[enrolled, row.present, row.absent, row.late, row.leave].map((n, i) => (
        <TableCell key={i} className="text-right tabular-nums">
          {f.number(n)}
        </TableCell>
      ))}
      <TableCell className="text-right tabular-nums">
        {percent(row.percentage)}
      </TableCell>
    </>
  )
}

function exportDaily(
  data: DailySummaryDto,
  t: ReturnType<typeof useTranslations<"attendance.registers">>
) {
  const rows: (string | number | null)[][] = [
    [
      t("class"),
      t("section"),
      t("enrolled"),
      t("present"),
      t("absent"),
      t("late"),
      t("leave"),
      t("percent"),
      t("register"),
    ],
  ]
  for (const c of data.classes) {
    for (const s of c.sections) {
      rows.push([
        c.className,
        s.sectionName,
        s.enrolled,
        s.present,
        s.absent,
        s.late,
        s.leave,
        s.percentage,
        s.submitted ? t("taken") : (s.holiday ?? t("notTaken")),
      ])
    }
  }
  downloadCsv(`attendance-${data.date}`, rows)
}
