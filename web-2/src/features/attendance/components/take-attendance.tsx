"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeftIcon, CheckCircle2Icon, CircleIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryStates } from "nuqs"
import { useState } from "react"

import type {
  SubmissionStatusDto,
  SubmissionStatusRowDto,
} from "~/api/generated/model"
import { useAttendanceSubmissionStatus } from "~/api/generated/tenant-attendance"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { displaySettingsQuery } from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { todayIn } from "~/lib/format"
import { cn } from "~/lib/utils"

import { Register } from "./register"

/**
 * `/app/attendance/take`: the sections the user may take attendance in
 * (their own; every section for school-wide roles) with whether the day's
 * register is in, then one section's register. The day, period and
 * section are in the URL, so a teacher can bookmark their section.
 */
export function TakeAttendance() {
  const t = useTranslations("attendance.take")
  const display = useQuery(displaySettingsQuery())
  const timeZone = display.data?.locale.timeZone
  const [today] = useState(() => todayIn(timeZone))
  const [where, setWhere] = useQueryStates({
    date: parseAsString,
    period: parseAsString,
    section: parseAsString,
  })
  const date = where.date ?? today

  const status = useAttendanceSubmissionStatus({
    date,
    periodId: where.period ?? undefined,
  })
  const board = status.data
  const periodMode = board?.mode === "period"
  const period = board?.periods.find((p) => p.id === where.period) ?? null

  const back = () => void setWhere({ section: null })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        {where.section && (
          <Button variant="ghost" size="sm" onClick={back}>
            <ArrowLeftIcon data-icon="inline-start" />
            {t("allSections")}
          </Button>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="attendance-date">{t("day")}</Label>
          <Input
            id="attendance-date"
            type="date"
            className="w-44"
            value={date}
            max={today}
            onChange={(event) => {
              const next = event.target.value
              void setWhere({ date: !next || next === today ? null : next })
            }}
          />
        </div>
        {periodMode && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="attendance-period">{t("period")}</Label>
            <NativeSelect
              id="attendance-period"
              value={where.period ?? ""}
              onChange={(event) =>
                void setWhere({ period: event.target.value || null })
              }
            >
              <NativeSelectOption value="">
                {t("choosePeriod")}
              </NativeSelectOption>
              {board.periods.map((p) => (
                <NativeSelectOption key={p.id} value={p.id}>
                  {p.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>

      {status.isPending ? (
        <Skeleton className="h-48" />
      ) : status.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t("loadFailed")}
        </p>
      ) : where.section ? (
        periodMode && !period ? (
          <p className="text-sm text-muted-foreground">{t("pickPeriod")}</p>
        ) : (
          <Register
            key={`${where.section}:${date}:${period?.id ?? ""}`}
            sectionId={where.section}
            date={date}
            periodId={period?.id ?? null}
            onBack={back}
          />
        )
      ) : (
        <SectionBoard
          board={status.data}
          onOpen={(id) => void setWhere({ section: id })}
          periodChosen={!!period}
        />
      )}
    </div>
  )
}

/** Each section with whether the day's register is in. */
function SectionBoard({
  board,
  onOpen,
  periodChosen,
}: {
  board: SubmissionStatusDto
  onOpen: (sectionId: string) => void
  periodChosen: boolean
}) {
  const t = useTranslations("attendance.take")
  const f = useSchoolFormat()
  const { totals } = board

  if (!board.academicYearId) {
    return <p className="text-sm text-muted-foreground">{t("noSession")}</p>
  }
  if (board.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("noSections")}</p>
  }
  return (
    <section aria-labelledby="attendance-board" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="attendance-board" className="font-medium">
          {f.date(board.date)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {board.weekend
            ? t("weekend")
            : t("progress", {
                submitted: f.number(totals.submitted),
                open: f.number(totals.sections - totals.holiday),
              })}
          {board.mode === "period" && !periodChosen && ` · ${t("anyPeriod")}`}
        </p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {board.rows.map((row) => (
          <li key={row.sectionId}>
            <SectionCard row={row} onOpen={() => onOpen(row.sectionId)} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function SectionCard({
  row,
  onOpen,
}: {
  row: SubmissionStatusRowDto
  onOpen: () => void
}) {
  const t = useTranslations("attendance.take")
  const f = useSchoolFormat()
  const done = row.status === "submitted"
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none",
        done && "border-emerald-700/40"
      )}
    >
      {done ? (
        <CheckCircle2Icon className="size-5 shrink-0 text-emerald-700 dark:text-emerald-500" />
      ) : (
        <CircleIcon className="size-5 shrink-0 text-muted-foreground" />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">
          {t("sectionName", {
            className: row.className,
            section: row.sectionName,
          })}
        </span>
        <span className="text-sm text-muted-foreground">
          {done && row.submittedAt
            ? t("takenAt", { time: f.dateTime(row.submittedAt) })
            : row.status === "holiday"
              ? (row.holiday ?? t("closed"))
              : t("notTaken")}
        </span>
      </span>
      {row.status === "pending" && <Badge variant="outline">{t("take")}</Badge>}
    </button>
  )
}
