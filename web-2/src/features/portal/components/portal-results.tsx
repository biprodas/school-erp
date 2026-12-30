"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  LockIcon,
  TrophyIcon,
} from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"

import type {
  PortalResultSummaryDto,
  ResultRowDto,
} from "~/api/generated/model"
import {
  portalReportCard,
  usePortalResult,
  usePortalResults,
} from "~/api/generated/tenant-portal"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { childName } from "~/features/portal/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { withChild } from "../portal-nav"
import { useSelectedChild } from "../use-selected-child"
import { LoadFailed, NoChildren } from "./portal-states"

/**
 * `/student/results` (PRD 6.14): the published results of the selected
 * child, past sessions too. One opens in place (`?result=`), so the
 * phone's back button returns to the list.
 */
export function PortalResults() {
  const t = useTranslations("portal.results")
  const locale = useLocale()
  const { children, child } = useSelectedChild()

  if (children.isPending) return <ResultsSkeleton />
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
      </header>
      {/* Keyed: another child starts from their own loading state. */}
      <ChildResults key={child.studentId} studentId={child.studentId} />
    </div>
  )
}

function ChildResults({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.results")
  const [openId, setOpenId] = useQueryState(
    "result",
    parseAsString.withOptions({ history: "push", scroll: true })
  )
  const query = usePortalResults(studentId)

  if (query.isPending) return <ListSkeleton />
  if (query.isError) return <LoadFailed retry={query.refetch} />
  if (query.data.blocked) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LockIcon />
          </EmptyMedia>
          <EmptyTitle>{t("heldTitle")}</EmptyTitle>
          <EmptyDescription>{t("heldBody")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            href={withChild("/student/fees", studentId)}
            className={buttonVariants({ variant: "outline" })}
          >
            {t("seeFees")}
          </Link>
        </EmptyContent>
      </Empty>
    )
  }
  const { results } = query.data
  // Another child's result, or one taken back, falls back to the list.
  const open = results.find((r) => r.id === openId)
  if (open) {
    return (
      <ResultDetail
        key={open.id}
        studentId={studentId}
        summary={open}
        onBack={() => void setOpenId(null)}
      />
    )
  }
  if (!results.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TrophyIcon />
          </EmptyMedia>
          <EmptyTitle>{t("noneTitle")}</EmptyTitle>
          <EmptyDescription>{t("noneBody")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <ul aria-label={t("list")} className="divide-y rounded-xl border bg-card">
      {results.map((r) => (
        <ResultItem key={r.id} result={r} onOpen={() => void setOpenId(r.id)} />
      ))}
    </ul>
  )
}

/** GPA with two decimals; the percentage where there are no grade points. */
function useScore() {
  const t = useTranslations("portal.results")
  const f = useSchoolFormat()
  return ({ gpa, percentage }: { gpa: number | null; percentage: number }) =>
    gpa === null ? f.percent(percentage) : t("gpaOf", { gpa: f.fixed(gpa) })
}

function Outcome({ passed }: { passed: boolean }) {
  const t = useTranslations("exams.results")
  return (
    <Badge variant={passed ? "secondary" : "destructive"}>
      {t(passed ? "pass" : "fail")}
    </Badge>
  )
}

function ResultItem({
  result: r,
  onOpen,
}: {
  result: PortalResultSummaryDto
  onOpen: () => void
}) {
  const t = useTranslations("portal.results")
  const f = useSchoolFormat()
  const score = useScore()
  return (
    <li className="relative flex items-center gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {/* The whole row opens it: the button covers the row. */}
        <button
          type="button"
          onClick={onOpen}
          className="text-left font-medium break-words outline-none after:absolute after:inset-0 hover:underline focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
        >
          {r.name}
        </button>
        <span className="text-sm text-muted-foreground">
          {[r.className, r.sessionName].filter(Boolean).join(" · ")}
        </span>
        <span className="text-xs text-muted-foreground">
          {t("published", { date: f.date(r.publishedAt) })}
        </span>
      </div>
      <div className="flex flex-col items-end gap-1 text-sm">
        <span className="font-semibold tabular-nums">{score(r)}</span>
        <span className="flex items-center gap-2">
          {t("gradeOf", { grade: r.grade })}
          <Outcome passed={r.passed} />
        </span>
      </div>
      <ChevronRightIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </li>
  )
}

function ResultDetail({
  studentId,
  summary,
  onBack,
}: {
  studentId: string
  summary: PortalResultSummaryDto
  onBack: () => void
}) {
  const t = useTranslations("portal.results")
  const f = useSchoolFormat()
  const query = usePortalResult(studentId, summary.id)

  return (
    <section aria-labelledby="result-title" className="flex flex-col gap-5">
      <Button variant="ghost" className="-ml-2 self-start" onClick={onBack}>
        <ArrowLeftIcon data-icon="inline-start" />
        {t("back")}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="result-title" className="text-lg font-semibold">
            {summary.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              summary.className,
              summary.sessionName,
              t("published", { date: f.date(summary.publishedAt) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Outcome passed={summary.passed} />
      </div>
      {query.isPending ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : query.isError ? (
        <LoadFailed retry={query.refetch} />
      ) : (
        <>
          <Facts result={query.data} />
          <Subjects result={query.data} />
          {query.data.remarks && (
            <div className="flex flex-col gap-1 text-sm">
              <h3 className="font-medium">{t("remarks")}</h3>
              <p className="break-words whitespace-pre-line">
                {query.data.remarks}
              </p>
            </div>
          )}
          <ReportCard studentId={studentId} result={query.data} />
        </>
      )}
    </section>
  )
}

function Facts({ result: r }: { result: ResultRowDto }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const facts: [string, string][] = [
    ...(r.gpa !== null ? [[t("gpa"), f.fixed(r.gpa)] as [string, string]] : []),
    [t("grade"), r.grade],
    [
      t("total"),
      t("outOf", { marks: f.number(r.total), full: f.number(r.fullMarks) }),
    ],
    [t("percentage"), f.percent(r.percentage)],
  ]
  // Null when the school keeps positions off its report cards.
  if (r.positionSection !== null) {
    facts.push([t("positionSection"), f.plain(r.positionSection)])
  }
  if (r.positionClass !== null) {
    facts.push([t("positionClass"), f.plain(r.positionClass)])
  }
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Subjects({ result }: { result: ResultRowDto }) {
  const t = useTranslations("exams.results")
  const tc = useTranslations("academics.curriculum.components")
  const f = useSchoolFormat()
  // A part the catalog doesn't know shows its code.
  const part = (code: string) =>
    tc.has(code as "cq") ? tc(code as "cq") : code.toUpperCase()

  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <TableCaption className="sr-only">
          {t("marksOf", { name: result.name })}
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t("subject")}</TableHead>
            <TableHead className="text-right">{t("marks")}</TableHead>
            <TableHead>{t("grade")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.subjects.map((s) => {
            const failed = !s.passed && !s.exempt
            return (
              <TableRow key={s.classSubjectId}>
                <TableCell className="whitespace-normal">
                  <span className="flex flex-col">
                    <span>
                      {s.subjectName}
                      {s.isFourth && (
                        <span className="text-muted-foreground">
                          {" · "}
                          {t("fourth")}
                        </span>
                      )}
                    </span>
                    {s.components.length > 1 && (
                      <span className="text-sm text-muted-foreground">
                        {s.components
                          .filter((c) => !c.exempt)
                          .map((c) =>
                            t("part", {
                              part: part(c.code),
                              marks: c.absent
                                ? t("absent")
                                : f.number(c.value ?? 0),
                            })
                          )
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {s.exempt
                    ? t("exempt")
                    : s.absent
                      ? t("absent")
                      : t("outOf", {
                          marks: f.number(s.marks),
                          full: f.number(s.fullMarks),
                        })}
                </TableCell>
                <TableCell className={cn(failed && "text-destructive")}>
                  {s.grade ?? (s.exempt ? "–" : t(s.passed ? "pass" : "fail"))}
                  {failed && s.grade && (
                    <span className="sr-only"> {t("failedMark")}</span>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

function ReportCard({
  studentId,
  result,
}: {
  studentId: string
  result: ResultRowDto
}) {
  const t = useTranslations("portal.results")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const download = useMutation({
    mutationFn: () => portalReportCard(studentId, result.id),
    // A short-lived link to a file the browser saves.
    onSuccess: ({ url }) => window.location.assign(url),
    // Held or taken back since the page opened: show how it stands now.
    onError: () =>
      invalidateApi(queryClient, `/api/portal/children/${studentId}/results`),
  })
  if (!result.reportCardAt) {
    return <p className="text-sm text-muted-foreground">{t("noCard")}</p>
  }
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        focusableWhenDisabled
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        <DownloadIcon data-icon="inline-start" />
        {t("download")}
      </Button>
      {download.error && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(download.error))}
        </p>
      )}
    </div>
  )
}

const ListSkeleton = () => <Skeleton aria-hidden className="h-60 rounded-xl" />

function ResultsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <ListSkeleton />
    </div>
  )
}
