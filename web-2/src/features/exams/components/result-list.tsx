"use client"

import { ChevronRightIcon, CombineIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { ResultDefinitionViewDto } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import { useResultDefinitionFindAll } from "~/api/generated/tenant-results"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { SessionPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import { byClass, phaseOf, resultHref, type ResultsView } from "../results"
import { CombineSheet } from "./combine-sheet"
import { Loading, Note, PhaseBadge, Problem } from "./result-bits"

/** A session's results by class: each exam's own, and combined ones. */
export function ResultList({
  session,
  view,
  onSession,
}: {
  session: string | null
  /** The sheet to open a result on. */
  view: ResultsView | null
  onSession: (id: string | null) => void
}) {
  const t = useTranslations("exams.results")
  const te = useTranslations("exams.list")
  const permissions = usePermissions()
  const current = useAcademicYearFindCurrent({
    query: { retry: false, enabled: !session },
  })
  const yearId = session ?? current.data?.id ?? null
  const query = useResultDefinitionFindAll(
    { academicYearId: yearId ?? undefined },
    // Results are worked out in the background: never trust an old list.
    { query: { enabled: !!yearId, staleTime: 0 } }
  )
  const [combining, setCombining] = useState(false)
  const noCurrent =
    !session &&
    isApiError(current.error) &&
    current.error.code === "NO_CURRENT_SESSION"
  const mayCombine = allows(permissions, { permission: "results:publish" })
  const error = query.error ?? (session ? null : current.error)
  const classes = byClass(query.data ?? [])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SessionPicker
          className="w-full sm:w-56"
          value={yearId}
          onChange={onSession}
        />
        {mayCombine && yearId && (
          <Button variant="outline" onClick={() => setCombining(true)}>
            <CombineIcon data-icon="inline-start" />
            {t("combine.open")}
          </Button>
        )}
      </div>
      {noCurrent ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{te("noSessionTitle")}</EmptyTitle>
            <EmptyDescription>{te("noSessionDescription")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/app/academics/sessions"
              className={buttonVariants({ variant: "outline" })}
            >
              {te("goToSessions")}
            </Link>
          </EmptyContent>
        </Empty>
      ) : error ? (
        <Problem
          error={error}
          onRetry={() => void (yearId ? query.refetch() : current.refetch())}
        />
      ) : !query.data ? (
        <Loading />
      ) : classes.length === 0 ? (
        <Note>{t("none")}</Note>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {classes.map(({ id, name, items }) => (
            <section
              key={id}
              aria-labelledby={`class-${id}`}
              className="flex flex-col rounded-xl border"
            >
              <h2 id={`class-${id}`} className="border-b px-4 py-3 font-medium">
                {name}
              </h2>
              <ul className="divide-y">
                {items.map((definition) => (
                  <li key={definition.id}>
                    <ResultLink definition={definition} view={view} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {yearId && (
        <CombineSheet
          open={combining}
          onOpenChange={setCombining}
          sessionId={yearId}
        />
      )}
    </div>
  )
}

function ResultLink({
  definition,
  view,
}: {
  definition: ResultDefinitionViewDto
  view: ResultsView | null
}) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const { status, exams } = definition
  const phase = phaseOf(status)
  const unopened = exams.filter((e) => e.sheets === 0)
  return (
    <Link
      href={resultHref(definition.academicYearId, definition.id, view)}
      className="flex items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="break-words">{definition.name}</span>
        <span className="text-sm text-muted-foreground">
          {[
            !definition.examId &&
              exams
                .map((e) =>
                  t("examShare", {
                    exam: e.name ?? t("deletedExam"),
                    weight: f.percent(e.weight),
                  })
                )
                .join(" + "),
            (phase === "waiting" || phase === "changed") &&
              (unopened.length
                ? t("notOpened", {
                    exam: unopened[0].name ?? t("deletedExam"),
                  })
                : t("approved", {
                    done: f.number(status.approved),
                    total: f.number(status.sheets),
                  })),
            phase === "published" &&
              definition.publishedAt &&
              t("publishedOn", { date: f.date(definition.publishedAt) }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <PhaseBadge phase={phase} />
      <ChevronRightIcon
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
    </Link>
  )
}
