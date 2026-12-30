"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from "nuqs"
import type { ReactNode } from "react"

import type { AgingBucketsDto, DueStudentDto } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  useFeeReportCollectionVsDemand,
  useFeeReportDailyCollection,
  useFeeReportDefaulters,
  useFeeReportDiscounts,
  useFeeReportDues,
  useFeeReportHeadWise,
} from "~/api/generated/tenant-fees"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { ReportExcelButton } from "~/features/reports/report-excel-button"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { downloadCsv } from "~/lib/csv"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

const REPORTS = ["dues", "demand", "daily", "heads", "discounts"] as const
type Report = (typeof REPORTS)[number]

export const BUCKETS = ["current", "0-30", "31-60", "61-90", "90+"] as const
/** Message keys for the aging buckets (keys can't hold a dash-digit). */
const BUCKET_KEY = {
  current: "current",
  "0-30": "d0to30",
  "31-60": "d31to60",
  "61-90": "d61to90",
  "90+": "d90plus",
} as const satisfies Record<(typeof BUCKETS)[number], string>

/** Money as a plain number of taka for a CSV cell (minor units / 100). */
const csvMoney = (minor: number) => minor / 100

/**
 * `/app/fees/reports` (PRD 6.10, `fees:read`): the due list with aging
 * (or only the defaulters), collection against demand per month, each
 * collector's day, what was collected per fee head and the discounts
 * given. The due list follows the caller's sections; the other reports
 * need `fees:read` school-wide, and the server says so otherwise.
 */
export function FeeReports() {
  const t = useTranslations("fees.reports")
  const permissions = usePermissions()
  const [report, setReport] = useQueryState(
    "report",
    parseAsStringLiteral(REPORTS).withDefault("dues")
  )

  if (!allows(permissions, { permission: "fees:read" })) return <NoAccess />

  return (
    <Tabs
      value={report}
      onValueChange={(value) => void setReport(value as Report)}
    >
      <TabsList
        variant="line"
        aria-label={t("tabsLabel")}
        className="w-full justify-start overflow-x-auto"
      >
        {REPORTS.map((name) => (
          <TabsTrigger key={name} value={name} className="flex-none">
            {t(`tabs.${name}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="dues" className="pt-4">
        {report === "dues" && <DuesReport />}
      </TabsContent>
      <TabsContent value="demand" className="pt-4">
        {report === "demand" && <DemandReport />}
      </TabsContent>
      <TabsContent value="daily" className="pt-4">
        {report === "daily" && <DailyCollectionReport />}
      </TabsContent>
      <TabsContent value="heads" className="pt-4">
        {report === "heads" && <HeadWiseReport />}
      </TabsContent>
      <TabsContent value="discounts" className="pt-4">
        {report === "discounts" && <DiscountReport />}
      </TabsContent>
    </Tabs>
  )
}

/** Students who owe, by how overdue; with a day count, only defaulters. */
function DuesReport() {
  const t = useTranslations("fees.reports")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [where, setWhere] = useQueryStates(
    {
      session: parseAsString,
      class: parseAsString,
      section: parseAsString,
      asOf: parseAsString,
      minDays: parseAsInteger,
    },
    { history: "replace", scroll: false }
  )
  const session = where.session ?? current.data?.id ?? null
  const params = {
    ...(where.class && { classId: where.class }),
    ...(where.section && { sectionId: where.section }),
    ...(where.asOf && { asOf: where.asOf }),
  }
  const defaulters = where.minDays !== null
  const options = { placeholderData: keepPreviousData }
  const dues = useFeeReportDues(params, {
    query: { ...options, enabled: !defaulters },
  })
  const overdue = useFeeReportDefaulters(
    { ...params, minDays: where.minDays ?? 1 },
    { query: { ...options, enabled: defaulters } }
  )
  const query = defaulters ? overdue : dues
  const students = query.data?.students ?? []
  const totals = sumDues(students)
  const asOf = query.data?.asOf ?? where.asOf ?? today

  const exportRows = () =>
    downloadCsv(`${defaulters ? "fee-defaulters" : "fee-dues"}-${asOf}`, [
      [
        t("student"),
        t("studentId"),
        t("class"),
        t("section"),
        t("roll"),
        t("outstanding"),
        t("overdue"),
        ...BUCKETS.map((b) => t(`buckets.${BUCKET_KEY[b]}`)),
        t("oldestDue"),
      ],
      ...students.map((s) => [
        s.name,
        s.admissionNumber,
        s.className,
        s.sectionName,
        s.rollNo,
        csvMoney(s.outstanding),
        csvMoney(s.overdue),
        ...BUCKETS.map((b) => csvMoney(s.buckets[b])),
        s.oldestDueDate,
      ]),
    ])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SessionPicker
          value={session}
          onChange={(id) => void setWhere({ session: id, section: null })}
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
          <Label htmlFor="dues-as-of">{t("asOf")}</Label>
          <Input
            id="dues-as-of"
            type="date"
            value={where.asOf ?? today}
            onChange={(e) => void setWhere({ asOf: e.target.value || null })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dues-min-days">{t("minDays")}</Label>
          <Input
            id="dues-min-days"
            type="number"
            min={1}
            placeholder={t("minDaysPlaceholder")}
            value={where.minDays ?? ""}
            onChange={(e) => {
              const n = Number(e.target.value)
              void setWhere({
                minDays:
                  e.target.value === "" ? null : n >= 1 ? n : where.minDays,
              })
            }}
          />
        </div>
      </div>

      <ReportBody query={query}>
        <Summary
          items={[
            [t("students"), f.number(students.length)],
            [t("outstanding"), f.money(totals.outstanding)],
            ...BUCKETS.map(
              (b) =>
                [t(`buckets.${BUCKET_KEY[b]}`), f.money(totals.buckets[b])] as [
                  string,
                  string,
                ]
            ),
          ]}
        />
        <ReportLine
          text={t(defaulters ? "defaultersLine" : "duesLine", {
            count: students.length,
            date: f.date(asOf),
            days: where.minDays ?? 1,
          })}
          onExport={students.length ? exportRows : undefined}
        >
          <ReportExcelButton
            {...(defaulters
              ? {
                  report: "fees.defaulters",
                  params: { ...params, minDays: where.minDays ?? 1 },
                }
              : { report: "fees.dues", params })}
          />
        </ReportLine>
        {students.length > 0 && (
          <Scroll dim={query.isPlaceholderData}>
            <Table>
              <caption className="sr-only">
                {t(defaulters ? "defaultersCaption" : "tabs.dues")}
              </caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student")}</TableHead>
                  <TableHead>{t("section")}</TableHead>
                  <TableHead className="text-right">
                    {t("outstanding")}
                  </TableHead>
                  {BUCKETS.map((b) => (
                    <TableHead key={b} className="text-right">
                      {t(`buckets.${BUCKET_KEY[b]}`)}
                    </TableHead>
                  ))}
                  <TableHead>{t("oldestDue")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => (
                  <TableRow key={s.studentId}>
                    <TableCell>
                      <Link
                        href={`/app/students/${s.studentId}?tab=fees`}
                        className="flex flex-col hover:underline"
                      >
                        <span className="font-medium">{s.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {s.admissionNumber}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      {t("sectionName", {
                        className: s.className,
                        section: s.sectionName,
                      })}
                      {s.rollNo && (
                        <span className="text-muted-foreground">
                          {" · "}
                          {t("rollNo", { roll: s.rollNo })}
                        </span>
                      )}
                    </TableCell>
                    <Money value={s.outstanding} strong />
                    {BUCKETS.map((b) => (
                      <Money key={b} value={s.buckets[b]} blankZero />
                    ))}
                    <TableCell>{f.date(s.oldestDueDate)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>{t("total")}</TableCell>
                  <Money value={totals.outstanding} strong />
                  {BUCKETS.map((b) => (
                    <Money key={b} value={totals.buckets[b]} />
                  ))}
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </Scroll>
        )}
      </ReportBody>
    </div>
  )
}

/** Each student's owed amounts added up, by bucket. */
export function sumDues(students: DueStudentDto[]) {
  const buckets = Object.fromEntries(
    BUCKETS.map((b) => [b, 0])
  ) as unknown as AgingBucketsDto
  let outstanding = 0
  for (const s of students) {
    outstanding += s.outstanding
    for (const b of BUCKETS) buckets[b] += s.buckets[b]
  }
  return { outstanding, buckets }
}

/** Billed, discounted, adjusted and collected per month, for a class or all. */
function DemandReport() {
  const t = useTranslations("fees.reports")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const [where, setWhere] = useQueryStates(
    { fromMonth: parseAsString, toMonth: parseAsString, class: parseAsString },
    { history: "replace", scroll: false }
  )
  const from = where.fromMonth ?? `${today.slice(0, 4)}-01`
  const to = where.toMonth ?? today.slice(0, 7)
  const backwards = to < from
  const query = useFeeReportCollectionVsDemand(
    { from, to, ...(where.class && { classId: where.class }) },
    { query: { enabled: !backwards, placeholderData: keepPreviousData } }
  )
  const periods = query.data?.periods ?? []
  const totals = query.data?.totals
  const rate = (collected: number, demand: number) =>
    demand > 0 ? f.percent(Math.round((collected / demand) * 1000) / 10) : "–"
  const columns = [
    "billed",
    "discounts",
    "adjusted",
    "demand",
    "collected",
    "outstanding",
  ] as const

  const exportRows = () =>
    downloadCsv(`collection-vs-demand-${from}-${to}`, [
      [t("month"), ...columns.map((c) => t(`demand.${c}`))],
      ...periods.map((p) => [p.period, ...columns.map((c) => csvMoney(p[c]))]),
    ])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RangeInput
          id="demand"
          type="month"
          from={from}
          to={to}
          onFrom={(v) => void setWhere({ fromMonth: v })}
          onTo={(v) => void setWhere({ toMonth: v })}
        />
        <ClassPicker
          value={where.class}
          onChange={(id) => void setWhere({ class: id })}
          clearable
        />
      </div>
      <ReportBody query={query} backwards={backwards}>
        {totals && (
          <Summary
            items={[
              [t("demand.demand"), f.money(totals.demand)],
              [t("demand.collected"), f.money(totals.collected)],
              [t("demand.outstanding"), f.money(totals.outstanding)],
              [t("demand.rate"), rate(totals.collected, totals.demand)],
            ]}
          />
        )}
        <ReportLine
          text={t("demandLine", {
            count: periods.length,
            from: f.month(from),
            to: f.month(to),
          })}
          onExport={periods.length ? exportRows : undefined}
        />
        {periods.length > 0 && totals && (
          <Scroll dim={query.isPlaceholderData}>
            <Table>
              <caption className="sr-only">{t("tabs.demand")}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("month")}</TableHead>
                  {columns.map((c) => (
                    <TableHead key={c} className="text-right">
                      {t(`demand.${c}`)}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">
                    {t("demand.rate")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((p) => (
                  <TableRow key={p.period}>
                    <TableCell>{f.month(p.period)}</TableCell>
                    {columns.map((c) => (
                      <Money
                        key={c}
                        value={p[c]}
                        strong={c === "outstanding"}
                      />
                    ))}
                    <TableCell className="text-right tabular-nums">
                      {rate(p.collected, p.demand)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>{t("total")}</TableCell>
                  {columns.map((c) => (
                    <Money
                      key={c}
                      value={totals[c]}
                      strong={c === "outstanding"}
                    />
                  ))}
                  <TableCell className="text-right tabular-nums">
                    {rate(totals.collected, totals.demand)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </Scroll>
        )}
      </ReportBody>
    </div>
  )
}

/**
 * One day's takings per collector, by method, with every receipt they
 * issued; cancelled receipts are listed but not counted, so the cash in
 * hand matches the valid receipts.
 */
function DailyCollectionReport() {
  const t = useTranslations("fees.reports")
  const tr = useTranslations("fees.receipt")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const permissions = usePermissions()
  const mayOpen = allows(permissions, {
    permission: ["fees:collect", "ledger:read"],
  })
  const [date, setDate] = useQueryState("date", parseAsString)
  const day = date ?? today
  const query = useFeeReportDailyCollection(
    { date: day },
    { query: { placeholderData: keepPreviousData } }
  )
  const collectors = query.data?.collectors ?? []

  const exportRows = () =>
    downloadCsv(`daily-collection-${day}`, [
      [
        t("daily.collector"),
        t("daily.receipt"),
        t("daily.time"),
        t("daily.payer"),
        t("daily.method"),
        t("daily.status"),
        t("daily.amount"),
      ],
      ...collectors.flatMap((c) =>
        c.receipts.map((r) => [
          c.receivedByName ?? t("daily.unknown"),
          r.number,
          f.dateTime(r.receivedAt),
          r.payer,
          tr(`channels.${r.channel}`),
          t(`daily.statuses.${r.status}`),
          csvMoney(r.amount),
        ])
      ),
    ])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="daily-date">{t("daily.date")}</Label>
          <Input
            id="daily-date"
            type="date"
            value={day}
            max={today}
            onChange={(e) => void setDate(e.target.value || null)}
          />
        </div>
      </div>
      <ReportBody query={query}>
        {query.data && (
          <Summary
            items={[
              [t("daily.collected"), f.money(query.data.total)],
              [
                t("daily.receipts"),
                f.number(collectors.reduce((n, c) => n + c.count, 0)),
              ],
              [t("daily.collectors"), f.number(collectors.length)],
            ]}
          />
        )}
        <ReportLine
          text={t("dailyLine", {
            count: collectors.length,
            date: f.date(day),
          })}
          onExport={collectors.length ? exportRows : undefined}
        />
        {collectors.map((c) => {
          const name = c.receivedByName ?? t("daily.unknown")
          const headingId = `collector-${c.receivedBy ?? "unknown"}`
          return (
            <section
              key={c.receivedBy ?? "unknown"}
              aria-labelledby={headingId}
              className={cn(
                "flex flex-col gap-2 rounded-lg border p-4",
                query.isPlaceholderData && "opacity-60"
              )}
            >
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 id={headingId} className="font-medium">
                  {name}
                </h2>
                <span className="text-sm text-muted-foreground">
                  {t("daily.collectorLine", {
                    count: c.count,
                    amount: f.money(c.total),
                  })}
                </span>
                {c.cancelled > 0 && (
                  <span className="text-sm text-muted-foreground">
                    {t("daily.cancelledLine", {
                      amount: f.money(c.cancelled),
                    })}
                  </span>
                )}
              </div>
              <ul
                className="flex flex-wrap gap-2"
                aria-label={t("daily.byMethod")}
              >
                {Object.entries(c.byChannel).map(([channel, amount]) => (
                  <li key={channel}>
                    <Badge variant="secondary">
                      {tr(`channels.${channel}` as "channels.cash")}{" "}
                      {f.money(amount)}
                    </Badge>
                  </li>
                ))}
              </ul>
              <Scroll>
                <Table>
                  <caption className="sr-only">
                    {t("daily.receiptsOf", { name })}
                  </caption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("daily.receipt")}</TableHead>
                      <TableHead>{t("daily.time")}</TableHead>
                      <TableHead>{t("daily.payer")}</TableHead>
                      <TableHead>{t("daily.method")}</TableHead>
                      <TableHead className="text-right">
                        {t("daily.amount")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {c.receipts.map((r) => {
                      const cancelled = r.status === "cancelled"
                      return (
                        <TableRow key={r.paymentId}>
                          <TableCell>
                            <span className="flex flex-wrap items-center gap-2">
                              {mayOpen ? (
                                <Link
                                  href={`/app/fees/payments?payment=${r.paymentId}`}
                                  className={cn(
                                    "hover:underline",
                                    cancelled && "line-through"
                                  )}
                                >
                                  {r.number}
                                </Link>
                              ) : (
                                <span
                                  className={cn(cancelled && "line-through")}
                                >
                                  {r.number}
                                </span>
                              )}
                              {cancelled && (
                                <Badge variant="outline">
                                  {t("daily.statuses.cancelled")}
                                </Badge>
                              )}
                            </span>
                          </TableCell>
                          <TableCell>{f.dateTime(r.receivedAt)}</TableCell>
                          <TableCell>{r.payer}</TableCell>
                          <TableCell>{tr(`channels.${r.channel}`)}</TableCell>
                          <TableCell
                            className={cn(
                              "text-right tabular-nums",
                              cancelled && "text-muted-foreground line-through"
                            )}
                          >
                            {f.money(r.amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={4}>{t("total")}</TableCell>
                      <Money value={c.total} strong />
                    </TableRow>
                  </TableFooter>
                </Table>
              </Scroll>
            </section>
          )
        })}
      </ReportBody>
    </div>
  )
}

/** What payments received in a date range settled, per fee head. */
function HeadWiseReport() {
  const t = useTranslations("fees.reports")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const [where, setWhere] = useQueryStates(
    { from: parseAsString, to: parseAsString },
    { history: "replace", scroll: false }
  )
  const from = where.from ?? `${today.slice(0, 8)}01`
  const to = where.to ?? today
  const backwards = to < from
  const query = useFeeReportHeadWise(
    { from, to },
    { query: { enabled: !backwards, placeholderData: keepPreviousData } }
  )
  const heads = query.data?.heads ?? []
  const total = query.data?.total ?? 0
  const label = (h: { head: string | null; kind: string }) =>
    h.head ?? t(h.kind === "fine" ? "heads.fines" : "heads.other")
  const share = (amount: number) =>
    total > 0 ? f.percent(Math.round((amount / total) * 1000) / 10) : "–"

  const exportRows = () =>
    downloadCsv(`head-wise-collection-${from}-${to}`, [
      [t("heads.head"), t("heads.amount")],
      ...heads.map((h) => [label(h), csvMoney(h.amount)]),
    ])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RangeInput
          id="heads"
          type="date"
          from={from}
          to={to}
          onFrom={(v) => void setWhere({ from: v })}
          onTo={(v) => void setWhere({ to: v })}
        />
      </div>
      <ReportBody query={query} backwards={backwards}>
        <ReportLine
          text={t("headsLine", {
            amount: f.money(total),
            from: f.date(from),
            to: f.date(to),
          })}
          onExport={heads.length ? exportRows : undefined}
        />
        {heads.length > 0 && (
          <Scroll dim={query.isPlaceholderData}>
            <Table>
              <caption className="sr-only">{t("tabs.heads")}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("heads.head")}</TableHead>
                  <TableHead className="text-right">
                    {t("heads.amount")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("heads.share")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {heads.map((h) => (
                  <TableRow key={`${h.feeHeadId ?? ""}:${h.kind}`}>
                    <TableCell>{label(h)}</TableCell>
                    <Money value={h.amount} />
                    <TableCell className="text-right tabular-nums">
                      {share(h.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>{t("total")}</TableCell>
                  <Money value={total} strong />
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          </Scroll>
        )}
      </ReportBody>
    </div>
  )
}

/** Discounts given per discount type over billed months. */
function DiscountReport() {
  const t = useTranslations("fees.reports")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const [where, setWhere] = useQueryStates(
    { fromMonth: parseAsString, toMonth: parseAsString, class: parseAsString },
    { history: "replace", scroll: false }
  )
  const from = where.fromMonth ?? `${today.slice(0, 4)}-01`
  const to = where.toMonth ?? today.slice(0, 7)
  const backwards = to < from
  const query = useFeeReportDiscounts(
    { from, to, ...(where.class && { classId: where.class }) },
    { query: { enabled: !backwards, placeholderData: keepPreviousData } }
  )
  const types = query.data?.types ?? []
  const total = query.data?.total ?? 0
  const name = (n: string) => n || t("discounts.deleted")

  const exportRows = () =>
    downloadCsv(`discounts-${from}-${to}`, [
      [t("discounts.type"), t("discounts.lines"), t("discounts.amount")],
      ...types.map((d) => [name(d.name), d.lines, csvMoney(d.amount)]),
    ])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <RangeInput
          id="discounts"
          type="month"
          from={from}
          to={to}
          onFrom={(v) => void setWhere({ fromMonth: v })}
          onTo={(v) => void setWhere({ toMonth: v })}
        />
        <ClassPicker
          value={where.class}
          onChange={(id) => void setWhere({ class: id })}
          clearable
        />
      </div>
      <ReportBody query={query} backwards={backwards}>
        <ReportLine
          text={t("discountsLine", {
            amount: f.money(total),
            from: f.month(from),
            to: f.month(to),
          })}
          onExport={types.length ? exportRows : undefined}
        />
        {types.length > 0 && (
          <Scroll dim={query.isPlaceholderData}>
            <Table>
              <caption className="sr-only">{t("tabs.discounts")}</caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("discounts.type")}</TableHead>
                  <TableHead className="text-right">
                    {t("discounts.lines")}
                  </TableHead>
                  <TableHead className="text-right">
                    {t("discounts.amount")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {types.map((d) => (
                  <TableRow key={d.discountTypeId}>
                    <TableCell>{name(d.name)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {f.number(d.lines)}
                    </TableCell>
                    <Money value={d.amount} />
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>{t("total")}</TableCell>
                  <Money value={total} strong />
                </TableRow>
              </TableFooter>
            </Table>
          </Scroll>
        )}
      </ReportBody>
    </div>
  )
}

/** A from–to pair of date or month inputs. */
function RangeInput({
  id,
  type,
  from,
  to,
  onFrom,
  onTo,
}: {
  id: string
  type: "date" | "month"
  from: string
  to: string
  onFrom: (value: string | null) => void
  onTo: (value: string | null) => void
}) {
  const t = useTranslations("fees.reports")
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-from`}>{t("from")}</Label>
        <Input
          id={`${id}-from`}
          type={type}
          value={from}
          max={to}
          onChange={(e) => onFrom(e.target.value || null)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-to`}>{t("to")}</Label>
        <Input
          id={`${id}-to`}
          type={type}
          value={to}
          min={from}
          onChange={(e) => onTo(e.target.value || null)}
        />
      </div>
    </>
  )
}

/** The loading, error or backwards-range state, else the report. */
function ReportBody({
  query,
  backwards = false,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown }
  backwards?: boolean
  children: ReactNode
}) {
  const t = useTranslations("fees.reports")
  const ta = useTranslations("apiErrors")
  if (backwards)
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("backwards")}
      </p>
    )
  if (query.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {ta(apiErrorMessage(query.error))}
      </p>
    )
  if (query.isPending) return <Skeleton className="h-64" />
  return <>{children}</>
}

/** Headline figures above a report. */
function Summary({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-lg border p-3">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What the report covers, with an export button when it has rows. */
function ReportLine({
  text,
  onExport,
  children,
}: {
  text: string
  onExport?: () => void
  /** Other ways to export, shown with the first. */
  children?: ReactNode
}) {
  const t = useTranslations("fees.reports")
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm" aria-live="polite">
        {text}
      </p>
      {onExport && (
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" onClick={onExport}>
            <DownloadIcon data-icon="inline-start" />
            {t("export")}
          </Button>
          {children}
        </div>
      )}
    </div>
  )
}

function Scroll({ dim, children }: { dim?: boolean; children: ReactNode }) {
  return (
    <div className={cn("overflow-x-auto", dim && "opacity-60")}>{children}</div>
  )
}

/** A right-aligned money cell. */
function Money({
  value,
  strong,
  blankZero,
}: {
  value: number
  strong?: boolean
  blankZero?: boolean
}) {
  const f = useSchoolFormat()
  return (
    <TableCell
      className={cn("text-right tabular-nums", strong && "font-medium")}
    >
      {blankZero && value === 0 ? "" : f.money(value)}
    </TableCell>
  )
}
