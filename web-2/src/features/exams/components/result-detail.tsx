"use client"

import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
  useQueryStates,
} from "nuqs"
import { useState } from "react"

import type {
  ResultDefinitionViewDto,
  ResultViewDto,
} from "~/api/generated/model"
import {
  getResultDefinitionAnalysisQueryKey,
  getResultDefinitionFailedQueryKey,
  getResultDefinitionRowsQueryKey,
  useResultDefinitionAnalysis,
  useResultDefinitionFailed,
  useResultDefinitionFindOne,
  useResultDefinitionRows,
} from "~/api/generated/tenant-results"
import { useLeaveGuard } from "~/components/forms/unsaved-changes"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { buttonVariants } from "~/components/ui/button"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { pollDelay } from "~/features/jobs/jobs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  gradeOrder,
  phaseOf,
  reportCardsHref,
  subjectColumns,
  summaryOf,
  VIEWS,
  type ResultsView,
} from "../results"
import { boardHref, SHEET_KEYS } from "../sheets"
import { ResultActions } from "./result-actions"
import { Loading, Note, PhaseBadge, Problem } from "./result-bits"
import { ResultExport } from "./result-export"
import {
  AnalysisTable,
  FailedTable,
  MeritTable,
  TabulationTable,
} from "./result-tables"
import { StudentResultSheet } from "./student-result-sheet"
import { useMayPrintCards } from "./student-report-card"

/** One result: where it stands, what can be done with it, its sheets. */
export function ResultDetail({
  id,
  onDeleted,
}: {
  id: string
  onDeleted: () => void
}) {
  const t = useTranslations("exams.results")
  const guard = useLeaveGuard()
  const [session] = useQueryState("session", parseAsString)
  const query = useResultDefinitionFindOne(id, {
    query: {
      retry: false,
      // The last approval starts the tabulation by itself: watch for it.
      refetchInterval: ({ state }) =>
        state.data && phaseOf(state.data.status) === "pending"
          ? pollDelay(state.dataUpdateCount)
          : false,
    },
  })
  const definition = query.data
  const missing =
    isApiError(query.error) && [400, 404].includes(query.error.status)
  const year = definition?.academicYearId ?? session
  const back = year
    ? `/app/exams/results?session=${encodeURIComponent(year)}`
    : "/app/exams/results"

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={back}
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "self-start",
        })}
        onNavigate={(event) => guard(event, back)}
      >
        <ArrowLeftIcon data-icon="inline-start" />
        {t("all")}
      </Link>
      {definition ? (
        <Loaded definition={definition} onDeleted={onDeleted} />
      ) : missing ? (
        <Note>{t("notFound")}</Note>
      ) : query.error ? (
        <Problem error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Loading />
      )}
    </div>
  )
}

function Loaded({
  definition,
  onDeleted,
}: {
  definition: ResultDefinitionViewDto
  onDeleted: () => void
}) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const { id, computedAt } = definition
  const phase = phaseOf(definition.status)
  // A new tabulation is a new set of rows.
  const rows = useResultDefinitionRows(id, undefined, {
    query: {
      queryKey: [...getResultDefinitionRowsQueryKey(id), computedAt],
      enabled: !!computedAt,
      placeholderData: keepPreviousData,
    },
  })

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold break-words">
            {definition.name}
            <PhaseBadge phase={phase} />
          </h2>
          <p className="text-sm text-muted-foreground">
            {[
              definition.schoolClass?.name,
              definition.academicYear?.name,
              phase === "published" &&
                definition.publishedAt &&
                t("publishedOn", { date: f.date(definition.publishedAt) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <ResultActions
          definition={definition}
          students={rows.data?.length ?? 0}
          onDeleted={onDeleted}
        />
      </div>
      <Standing definition={definition} />
      {computedAt &&
        (rows.error ? (
          <Problem error={rows.error} onRetry={() => void rows.refetch()} />
        ) : !rows.data ? (
          <Loading />
        ) : rows.data.length === 0 ? (
          <Note>{t("noRows")}</Note>
        ) : (
          <ResultSheets definition={definition} rows={rows.data} />
        ))}
    </>
  )
}

/** What the result waits for, and how far each exam's marks are. */
function Standing({ definition }: { definition: ResultDefinitionViewDto }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const phase = phaseOf(definition.status)
  const combined = !definition.examId
  const waits = phase === "waiting" || phase === "changed"
  if (!waits && !combined && phase !== "pending") return null
  const seesSheets = allows(permissions, { permission: SHEET_KEYS })

  return (
    <div className="flex flex-col gap-3">
      {(waits || phase === "pending") && (
        <Alert>
          <AlertDescription>
            {t(
              phase === "waiting" && definition.computedAt
                ? "standing.stale"
                : `standing.${phase}`
            )}
          </AlertDescription>
        </Alert>
      )}
      {(waits || combined) && (
        <ul
          aria-label={t("examsOf")}
          className="flex flex-col divide-y rounded-lg border text-sm"
        >
          {definition.exams.map((exam) => (
            <li
              key={exam.examId}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"
            >
              <span className="font-medium">
                {combined
                  ? t("examShare", {
                      exam: exam.name ?? t("deletedExam"),
                      weight: f.percent(exam.weight),
                    })
                  : exam.name}
              </span>
              <span className="flex flex-wrap items-center gap-x-4 text-muted-foreground">
                {exam.name === null
                  ? t("deletedExamHint")
                  : exam.sheets === 0
                    ? t("notOpenedYet")
                    : t("approved", {
                        done: f.number(exam.approved),
                        total: f.number(exam.sheets),
                      })}
                {seesSheets && exam.status === "open" && (
                  <Link
                    href={boardHref(exam.examId)}
                    className="text-foreground underline underline-offset-4"
                  >
                    {t("seeSheets")}
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ResultSheets({
  definition,
  rows,
}: {
  definition: ResultDefinitionViewDto
  rows: ResultViewDto[]
}) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const { id, computedAt } = definition
  const mayPrint = useMayPrintCards()
  const cardsHref = reportCardsHref(definition.academicYearId, id)
  const [where, setWhere] = useQueryStates(
    {
      view: parseAsStringLiteral(VIEWS).withDefault("tabulation"),
      section: parseAsString,
    },
    { history: "replace", scroll: false }
  )
  const { view } = where
  const sections = [
    ...new Map(rows.map((r) => [r.sectionId, r.sectionName])),
  ].sort((a, b) => a[1].localeCompare(b[1]))
  const section = sections.some(([s]) => s === where.section)
    ? where.section
    : null
  const inSection = <T extends { sectionId: string }>(list: T[]) =>
    section ? list.filter((r) => r.sectionId === section) : list
  const place = (r: { positionSection: number | null } & ClassPlace) =>
    section ? r.positionSection : r.positionClass
  const shown = inSection(rows).toSorted(
    (a, b) => (place(a) ?? Infinity) - (place(b) ?? Infinity)
  )

  const failed = useResultDefinitionFailed(id, undefined, {
    query: {
      queryKey: [...getResultDefinitionFailedQueryKey(id), computedAt],
      enabled: view === "failed",
    },
  })
  const params = section ? { sectionId: section } : undefined
  const analysis = useResultDefinitionAnalysis(id, params, {
    query: {
      queryKey: [
        ...getResultDefinitionAnalysisQueryKey(id, params),
        computedAt,
      ],
      enabled: view === "analysis",
      placeholderData: keepPreviousData,
    },
  })

  // The student stays while the sheet closes, so its text doesn't vanish.
  const [reading, setReading] = useState<{ open: boolean; id: string | null }>({
    open: false,
    id: null,
  })
  const open = (resultId: string) => setReading({ open: true, id: resultId })
  const failedRows = inSection(failed.data ?? [])
  // Next and previous follow the list on screen.
  const order = (view === "failed" ? failedRows : shown).map((r) => r.id)
  const student = rows.find((r) => r.id === reading.id) ?? null

  const summary = summaryOf(shown)
  const gpa = rows.some((r) => r.gpa !== null)
  const common = { place, gpa, showSection: !section, onOpen: open }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex w-full flex-col gap-1.5 sm:w-56">
          <Label htmlFor="results-section">{t("section")}</Label>
          <NativeSelect
            id="results-section"
            className="w-full"
            value={section ?? ""}
            onChange={(event) =>
              void setWhere({ section: event.target.value || null })
            }
          >
            <NativeSelectOption value="">{t("allSections")}</NativeSelectOption>
            {sections.map(([value, name]) => (
              <NativeSelectOption key={value} value={value}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-wrap gap-2">
          {mayPrint && (
            <Link
              href={cardsHref}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("card.open")}
            </Link>
          )}
          <ResultExport definitionId={id} view={view} sectionId={section} />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["students", f.number(summary.students)],
            ["passed", f.number(summary.passed)],
            ["failed", f.number(summary.failed)],
            ["passRate", f.percent(summary.passRate)],
          ] as const
        ).map(([key, value]) => (
          <div
            key={key}
            className="flex flex-col-reverse rounded-lg border px-4 py-3"
          >
            <dt className="text-sm text-muted-foreground">
              {t(`summary.${key}`)}
            </dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <Tabs
        value={view}
        onValueChange={(value) => void setWhere({ view: value as ResultsView })}
      >
        <TabsList
          variant="line"
          aria-label={t("viewsLabel")}
          className="w-full justify-start overflow-x-auto"
        >
          {VIEWS.map((name) => (
            <TabsTrigger key={name} value={name} className="flex-none">
              {t(`views.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="tabulation" className="pt-4">
          {view === "tabulation" && (
            <TabulationTable
              rows={shown}
              subjects={subjectColumns(rows)}
              {...common}
            />
          )}
        </TabsContent>
        <TabsContent value="merit" className="pt-4">
          {view === "merit" && <MeritTable rows={shown} {...common} />}
        </TabsContent>
        <TabsContent value="failed" className="pt-4">
          {view !== "failed" ? null : failed.error ? (
            <Problem
              error={failed.error}
              onRetry={() => void failed.refetch()}
            />
          ) : !failed.data ? (
            <Loading />
          ) : failedRows.length === 0 ? (
            <Note>{t("noneFailed")}</Note>
          ) : (
            <FailedTable rows={failedRows} {...common} />
          )}
        </TabsContent>
        <TabsContent value="analysis" className="pt-4">
          {view !== "analysis" ? null : analysis.error ? (
            <Problem
              error={analysis.error}
              onRetry={() => void analysis.refetch()}
            />
          ) : !analysis.data ? (
            <Loading />
          ) : (
            <AnalysisTable subjects={analysis.data} grades={gradeOrder(rows)} />
          )}
        </TabsContent>
      </Tabs>

      <StudentResultSheet
        open={reading.open && student !== null}
        onOpenChange={(next) => setReading((r) => ({ ...r, open: next }))}
        result={student}
        order={order}
        onShow={open}
        cardsHref={cardsHref}
        onSaved={(saved) =>
          queryClient.setQueryData<ResultViewDto[]>(
            [...getResultDefinitionRowsQueryKey(id), computedAt],
            (now) => now?.map((r) => (r.id === saved.id ? saved : r))
          )
        }
      />
    </>
  )
}

type ClassPlace = { positionClass: number | null }
