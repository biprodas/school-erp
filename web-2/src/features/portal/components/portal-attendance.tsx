"use client"

import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  CalendarCheckIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GraduationCapIcon,
  PartyPopperIcon,
  PlaneIcon,
} from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"

import type {
  AttendanceTallyDto,
  PortalAttendanceDayDto,
  PortalAttendanceDto,
} from "~/api/generated/model"
import { usePortalAttendance } from "~/api/generated/tenant-portal"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { StatGrid, StatTile } from "~/features/dashboard/components/stat-tile"
import {
  childName,
  type CountsAs,
  type PortalChild,
} from "~/features/portal/api"
import { displaySettingsQuery } from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { cn } from "~/lib/utils"

import {
  addMonths,
  holidayOn,
  MONTH_PATTERN,
  monthWeeks,
  weekdayOf,
  weekdaysFrom,
} from "../month-grid"
import { withChild } from "../portal-nav"
import { useSelectedChild } from "../use-selected-child"
import { LoadFailed, NoChildren, STATUS_ICONS } from "./portal-states"

const TONE: Record<CountsAs, string> = {
  present:
    "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  absent: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
  late: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  leave: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  half_day:
    "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
}

const KINDS: [CountsAs, keyof AttendanceTallyDto][] = [
  ["present", "present"],
  ["absent", "absent"],
  ["late", "late"],
  ["leave", "leave"],
  ["half_day", "halfDay"],
]

/**
 * `/student/attendance` (PRD 6.14): one month of the selected child as a
 * calendar (`?month=`), its percentage, and the session so far.
 */
export function PortalAttendance() {
  const t = useTranslations("portal.attendance")
  const locale = useLocale()
  const { children, child } = useSelectedChild()

  if (children.isPending) return <PageSkeleton />
  if (children.isError) return <LoadFailed retry={children.refetch} />
  if (!child) return <NoChildren />
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("description", { name: childName(child, locale) })}
        </p>
        <Link
          href={withChild("/student/attendance/leave", child.studentId)}
          className={buttonVariants({
            variant: "outline",
            className: "mt-2 self-start",
          })}
        >
          <PlaneIcon data-icon="inline-start" />
          {t("leave")}
        </Link>
      </header>
      {child.enrollment ? (
        // Keyed: another child starts from their own loading state.
        <ChildMonth key={child.studentId} child={child} />
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GraduationCapIcon />
            </EmptyMedia>
            <EmptyTitle>{t("notEnrolledTitle")}</EmptyTitle>
            <EmptyDescription>{t("notEnrolledBody")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  )
}

function ChildMonth({ child }: { child: PortalChild }) {
  const t = useTranslations("portal.attendance")
  const f = useSchoolFormat()
  const thisMonth = useSchoolToday().slice(0, 7)
  const [asked, setAsked] = useQueryState("month", parseAsString)
  // A month still to come, or a mistyped one, is this month.
  const month =
    asked && MONTH_PATTERN.test(asked) && asked < thisMonth ? asked : thisMonth
  const query = usePortalAttendance(
    child.studentId,
    { month },
    { query: { placeholderData: keepPreviousData } }
  )
  const show = (next: string) => void setAsked(next === thisMonth ? null : next)

  if (query.isPending) return <MonthSkeleton />
  if (query.isError) return <LoadFailed retry={query.refetch} />
  const { session } = query.data
  const data = query.isPlaceholderData ? null : query.data
  const tally = data?.tally
  const daysPresent = (x: AttendanceTallyDto) =>
    x.days > 0
      ? t("daysPresent", {
          count: x.days,
          present: f.number(x.present + x.late),
          days: f.number(x.days),
        })
      : undefined

  return (
    <>
      <StatGrid>
        <StatTile
          label={f.month(month)}
          icon={<CalendarDaysIcon />}
          value={
            !tally
              ? "…"
              : tally.percentage === null
                ? t("noRecords")
                : f.percent(tally.percentage)
          }
          hint={tally && daysPresent(tally)}
        />
        <StatTile
          label={t("session")}
          icon={<CalendarCheckIcon />}
          value={
            session?.percentage != null
              ? f.percent(session.percentage)
              : t("noRecords")
          }
          hint={session ? daysPresent(session) : undefined}
        />
      </StatGrid>

      <section aria-labelledby="month-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="month-title"
            aria-live="polite"
            className="text-lg font-semibold"
          >
            {f.month(month)}
          </h2>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label={t("previousMonth")}
              disabled={!session || month <= session.from.slice(0, 7)}
              onClick={() => show(addMonths(month, -1))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label={t("nextMonth")}
              disabled={month >= thisMonth}
              onClick={() => show(addMonths(month, 1))}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
        {data ? (
          <MonthDetail month={month} data={data} />
        ) : (
          <Skeleton className="h-80 rounded-xl" />
        )}
      </section>
    </>
  )
}

function MonthDetail({
  month,
  data,
}: {
  month: string
  data: PortalAttendanceDto
}) {
  const t = useTranslations("portal.attendance")
  const bn = useLocale() === "bn"
  const f = useSchoolFormat()
  const display = useQuery(displaySettingsQuery()).data?.locale
  const today = useSchoolToday()
  const byDate = new Map(data.days.map((d) => [d.date, d]))
  const label = (d: PortalAttendanceDayDto) => (bn ? d.labelBn : d.label)
  const nameOf = (h: { name: string; nameBn: string | null }) =>
    (bn && h.nameBn) || h.name
  // What a family looks for: the days that weren't simply Present.
  const notable = data.days.filter((d) => d.status !== "present")

  return (
    <>
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">
          {t("calendarCaption", { month: f.month(month) })}
        </caption>
        <thead>
          <tr>
            {weekdaysFrom(display?.weekStart).map((day) => (
              <th
                key={day}
                scope="col"
                className="pb-1 text-xs font-medium text-muted-foreground"
              >
                <span aria-hidden>{t(`weekdaysShort.${day}`)}</span>
                <span className="sr-only">{t(`weekdays.${day}`)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month, display?.weekStart).map((week, i) => (
            <tr key={i}>
              {week.map((date, j) => {
                if (!date) return <td key={j} />
                const day = byDate.get(date)
                const holiday = holidayOn(data.holidays, date)
                const weekend = display?.weekendDays.includes(weekdayOf(date))
                return (
                  <td
                    key={j}
                    aria-current={date === today ? "date" : undefined}
                    className={cn(
                      "h-14 rounded-lg border border-transparent p-1 text-center align-top text-sm sm:h-16",
                      day
                        ? TONE[day.countsAs]
                        : holiday || weekend
                          ? "bg-muted text-muted-foreground"
                          : "border-border",
                      date === today && "border-foreground font-semibold"
                    )}
                  >
                    <span className="flex flex-col items-center gap-1 [&_svg]:size-4">
                      {f.number(Number(date.slice(8)))}
                      {day ? (
                        <>
                          <span aria-hidden className="sm:hidden">
                            {STATUS_ICONS[day.countsAs]}
                          </span>
                          <span className="w-full truncate text-xs font-normal max-sm:sr-only">
                            {label(day)}
                          </span>
                        </>
                      ) : holiday ? (
                        <>
                          <PartyPopperIcon aria-hidden className="sm:hidden" />
                          <span className="w-full truncate text-xs font-normal max-sm:sr-only">
                            {nameOf(holiday)}
                          </span>
                        </>
                      ) : (
                        weekend && (
                          <span className="sr-only">{t("weekend")}</span>
                        )
                      )}
                    </span>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {data.tally.days > 0 ? (
        <ul
          aria-label={t("legend")}
          className="flex flex-wrap gap-2 text-sm [&_svg]:size-4"
        >
          {KINDS.filter(([, field]) => data.tally[field]).map(
            ([kind, field]) => (
              <li
                key={kind}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-2 py-1",
                  TONE[kind]
                )}
              >
                <span aria-hidden>{STATUS_ICONS[kind]}</span>
                {t(`kinds.${kind}`)}
                <strong>{f.number(data.tally[field] ?? 0)}</strong>
              </li>
            )
          )}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("noneTaken")}</p>
      )}

      {notable.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t("notableTitle")}</h3>
          <ul className="divide-y rounded-xl border">
            {notable.map((d) => (
              <li
                key={d.date}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
              >
                <span>
                  {f.date(d.date)}
                  <span className="text-muted-foreground">
                    {" · "}
                    {t(`weekdays.${weekdayOf(d.date)}`)}
                  </span>
                </span>
                <span
                  className={cn("rounded-md px-2 py-0.5", TONE[d.countsAs])}
                >
                  {label(d)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.holidays.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">{t("holidaysTitle")}</h3>
          <ul className="divide-y rounded-xl border">
            {data.holidays.map((h) => (
              <li
                key={`${h.dateFrom}-${h.name}`}
                className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2.5 text-sm"
              >
                <span>{nameOf(h)}</span>
                <span className="text-muted-foreground">
                  {h.dateTo === h.dateFrom
                    ? f.date(h.dateFrom)
                    : t("dateRange", {
                        start: f.date(h.dateFrom),
                        end: f.date(h.dateTo),
                      })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function MonthSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <MonthSkeleton />
    </div>
  )
}
