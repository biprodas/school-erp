"use client"

import { useMutation } from "@tanstack/react-query"
import { DownloadIcon, FileTextIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { parseAsString, useQueryStates } from "nuqs"
import { useState } from "react"

import {
  MonthlyRegisterPdfDtoPaper as Paper,
  type MonthlyRegisterDto,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  attendanceReportMonthlyPdf,
  useAttendanceReportMonthly,
} from "~/api/generated/tenant-attendance"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { Table } from "~/components/ui/table"
import { JobProgress } from "~/features/jobs/jobs"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { downloadCsv } from "~/lib/csv"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { usePercent } from "./report-bits"

const PAPERS = Object.values(Paper)

/**
 * A section's month as the register grid: a column per day (holidays and
 * weekends shaded), a symbol per student and day, and each student's
 * totals. The same register prints as a PDF in the paper layout.
 */
export function MonthlyRegister() {
  const t = useTranslations("attendance.registers")
  const ta = useTranslations("apiErrors")
  const today = useSchoolToday()
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [where, setWhere] = useQueryStates({
    session: parseAsString,
    class: parseAsString,
    section: parseAsString,
    month: parseAsString,
  })
  const session = where.session ?? current.data?.id ?? null
  const month = where.month ?? today.slice(0, 7)
  const sectionId = where.section

  const register = useAttendanceReportMonthly(
    { sectionId: sectionId ?? "", month },
    { query: { enabled: !!sectionId } }
  )
  const [paper, setPaper] = useState<(typeof PAPERS)[number]>(PAPERS[0])
  const [jobId, setJobId] = useState<string | null>(null)
  const pdf = useMutation({
    mutationFn: () =>
      attendanceReportMonthlyPdf({ sectionId: sectionId!, month, paper }),
    onSuccess: (job) => setJobId(job.id),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SessionPicker
          value={session}
          onChange={(id) =>
            void setWhere({ session: id, class: null, section: null })
          }
        />
        <ClassPicker
          value={where.class}
          onChange={(id) => void setWhere({ class: id, section: null })}
        />
        <SectionPicker
          academicYearId={session}
          classId={where.class}
          value={sectionId}
          onChange={(id) => {
            setJobId(null)
            void setWhere({ section: id })
          }}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="register-month">{t("month")}</Label>
          <Input
            id="register-month"
            type="month"
            value={month}
            max={today.slice(0, 7)}
            onChange={(event) => {
              setJobId(null)
              const next = event.target.value
              void setWhere({
                month: !next || next === today.slice(0, 7) ? null : next,
              })
            }}
          />
        </div>
      </div>

      {!sectionId ? (
        <p className="text-sm text-muted-foreground">{t("pickSection")}</p>
      ) : register.isPending ? (
        <Skeleton className="h-80" />
      ) : register.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(register.error))}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="register-paper">{t("paper")}</Label>
              <NativeSelect
                id="register-paper"
                value={paper}
                onChange={(event) =>
                  setPaper(event.target.value as (typeof PAPERS)[number])
                }
              >
                {PAPERS.map((p) => (
                  <NativeSelectOption key={p} value={p}>
                    {t(`papers.${p}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <Button disabled={pdf.isPending} onClick={() => pdf.mutate()}>
              <FileTextIcon data-icon="inline-start" />
              {t("pdf")}
            </Button>
            <Button
              variant="outline"
              className="sm:ml-auto"
              onClick={() => exportMonthly(register.data, t)}
            >
              <DownloadIcon data-icon="inline-start" />
              {t("export")}
            </Button>
          </div>
          {pdf.isError && (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(pdf.error))}
            </p>
          )}
          {jobId && <JobProgress jobId={jobId} label={t("makingPdf")} />}
          <Grid register={register.data} />
        </>
      )}
    </div>
  )
}

function Grid({ register }: { register: MonthlyRegisterDto }) {
  const t = useTranslations("attendance.registers")
  const f = useSchoolFormat()
  const percent = usePercent()
  const locale = useLocale()
  const bn = locale === "bn"
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow" })
  const { days, students } = register

  if (students.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("noStudents")}</p>
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-lg border">
        <Table className="w-max min-w-full border-collapse">
          <caption className="sr-only">
            {t("monthlyCaption", {
              section: `${register.section.className} – ${register.section.name}`,
              month: f.month(register.month),
            })}
          </caption>
          <thead>
            <tr className="border-b bg-muted/50">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-muted px-2 py-1 text-left font-medium"
              >
                {t("student")}
              </th>
              {days.map((d) => (
                <th
                  key={d.date}
                  scope="col"
                  title={d.offName ?? undefined}
                  className={cn(
                    "w-7 px-0.5 py-1 text-center font-normal tabular-nums",
                    d.off && "bg-muted text-muted-foreground"
                  )}
                >
                  <span className="block">{f.plain(d.day)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {weekday.format(new Date(`${d.date}T00:00:00`))}
                  </span>
                </th>
              ))}
              {(["present", "absent", "late", "leave"] as const).map((k) => (
                <th
                  key={k}
                  scope="col"
                  className="px-2 py-1 text-right font-medium"
                >
                  {t(`short.${k}`)}
                </th>
              ))}
              <th scope="col" className="px-2 py-1 text-right font-medium">
                {t("percent")}
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.enrollmentId} className="border-b last:border-0">
                <th
                  scope="row"
                  className="sticky left-0 z-10 max-w-48 truncate bg-card px-2 py-1 text-left font-normal"
                >
                  <span className="mr-2 text-muted-foreground tabular-nums">
                    {s.rollNo ?? "–"}
                  </span>
                  {(bn && s.nameBn) || s.name}
                </th>
                {s.cells.map((cell, i) => (
                  <td
                    key={days[i].date}
                    className={cn(
                      "px-0.5 py-1 text-center",
                      days[i].off && "bg-muted",
                      cell === "A" && "font-semibold text-destructive"
                    )}
                  >
                    {cell}
                  </td>
                ))}
                {[s.present, s.absent, s.late, s.leave].map((n, i) => (
                  <td key={i} className="px-2 py-1 text-right tabular-nums">
                    {f.number(n)}
                  </td>
                ))}
                <td className="px-2 py-1 text-right tabular-nums">
                  {percent(s.percentage)}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <p className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
        {register.legend.map((l) => (
          <span key={l.symbol}>
            <span className="font-medium text-foreground">{l.symbol}</span>{" "}
            {(bn && l.labelBn) || l.label}
          </span>
        ))}
      </p>
    </div>
  )
}

function exportMonthly(
  register: MonthlyRegisterDto,
  t: ReturnType<typeof useTranslations<"attendance.registers">>
) {
  const rows: (string | number | null)[][] = [
    [
      t("roll"),
      t("student"),
      ...register.days.map((d) => d.date),
      t("present"),
      t("absent"),
      t("late"),
      t("leave"),
      t("percent"),
    ],
  ]
  for (const s of register.students) {
    rows.push([
      s.rollNo,
      s.name,
      ...s.cells,
      s.present,
      s.absent,
      s.late,
      s.leave,
      s.percentage,
    ])
  }
  const { section } = register
  downloadCsv(
    `register-${section.className}-${section.name}-${register.month}`,
    rows
  )
}
