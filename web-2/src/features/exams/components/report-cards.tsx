"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryStates } from "nuqs"
import { useEffect, useState } from "react"

import type {
  ReportCardsDtoLanguage,
  ResultDefinitionViewDto,
  SectionReportCardsDto,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  resultDefinitionReportCards,
  useResultDefinitionFindAll,
  useResultDefinitionReportCardStatus,
} from "~/api/generated/tenant-results"
import { NoAccess } from "~/components/no-access"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Label } from "~/components/ui/label"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { ModuleGate } from "~/features/access/module-gate"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { JobProgress, trackJob, useJob } from "~/features/jobs/jobs"
import { SessionPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { byClass } from "../results"
import { Loading, Note, Problem } from "./result-bits"

const LANGUAGES = ["en", "bn"] as const

/**
 * `/app/exams/report-cards` (PRD 6.9 report cards): one result's sections
 * with how many cards each has, made as a PDF in the background. The
 * session and result are in the URL.
 */
export function ReportCards() {
  const permissions = usePermissions()
  // The results to choose from need their own key.
  const allowed =
    allows(permissions, { permission: "report_cards:print" }) &&
    allows(permissions, { permission: "results:read" })
  if (!allowed) return <NoAccess />
  return (
    <ModuleGate module="report_cards">
      <Chooser />
    </ModuleGate>
  )
}

function Chooser() {
  const t = useTranslations("exams.cards")
  const te = useTranslations("exams.list")
  const [{ session, result }, setWhere] = useQueryStates(
    { session: parseAsString, result: parseAsString },
    { history: "replace", scroll: false }
  )
  const current = useAcademicYearFindCurrent({
    query: { retry: false, enabled: !session },
  })
  const yearId = session ?? current.data?.id ?? null
  const query = useResultDefinitionFindAll(
    { academicYearId: yearId ?? undefined },
    // Results are worked out in the background: never trust an old list.
    { query: { enabled: !!yearId, staleTime: 0 } }
  )
  const noCurrent =
    !session &&
    isApiError(current.error) &&
    current.error.code === "NO_CURRENT_SESSION"
  const error = query.error ?? (session ? null : current.error)
  const ready = (query.data ?? []).filter((d) => d.computedAt)
  const chosen = ready.find((d) => d.id === result)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <SessionPicker
          className="w-full sm:w-56"
          value={yearId}
          onChange={(id) => void setWhere({ session: id, result: null })}
        />
        {ready.length > 0 && (
          <div className="flex w-full flex-col gap-1.5 sm:w-72">
            <Label htmlFor="cards-result">{t("result")}</Label>
            <NativeSelect
              id="cards-result"
              className="w-full"
              value={chosen?.id ?? ""}
              onChange={(event) =>
                void setWhere({ result: event.target.value || null })
              }
            >
              <NativeSelectOption value="">{t("choose")}</NativeSelectOption>
              {byClass(ready).map(({ id, name, items }) => (
                <NativeSelectOptGroup key={id} label={name}>
                  {items.map((d) => (
                    <NativeSelectOption key={d.id} value={d.id}>
                      {d.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>
      {noCurrent ? (
        <Note>{te("noSessionDescription")}</Note>
      ) : error ? (
        <Problem
          error={error}
          onRetry={() => void (yearId ? query.refetch() : current.refetch())}
        />
      ) : !query.data ? (
        <Loading />
      ) : ready.length === 0 ? (
        <div className="flex flex-col gap-3">
          <Note>{t("none")}</Note>
          <Link
            href="/app/exams/results"
            className={buttonVariants({
              variant: "outline",
              className: "self-start",
            })}
          >
            {t("goToResults")}
          </Link>
        </div>
      ) : chosen ? (
        <Cards key={chosen.id} definition={chosen} />
      ) : (
        <Note>{t("chooseHint")}</Note>
      )}
    </div>
  )
}

function Cards({ definition }: { definition: ResultDefinitionViewDto }) {
  const t = useTranslations("exams.cards")
  const tr = useTranslations("exams.results")
  const { id, status } = definition
  // Class teachers may be writing remarks meanwhile.
  const query = useResultDefinitionReportCardStatus(id, {
    query: { staleTime: 0 },
  })
  // Until changed, the school's language for cards.
  const [picked, setPicked] = useState<ReportCardsDtoLanguage | null>(null)

  if (query.error) {
    return <Problem error={query.error} onRetry={() => void query.refetch()} />
  }
  if (!query.data) return <Loading />
  const { sections } = query.data
  const language = picked ?? query.data.language
  if (!sections.length) return <Note>{tr("noRows")}</Note>

  return (
    <>
      <Alert>
        <AlertDescription>
          {t(
            !status.current
              ? "notCurrent"
              : status.published
                ? "published"
                : "notPublished"
          )}
        </AlertDescription>
      </Alert>
      <div className="flex w-full flex-col gap-1.5 sm:w-56">
        <Label htmlFor="cards-language">{t("language")}</Label>
        <NativeSelect
          id="cards-language"
          className="w-full"
          value={language}
          onChange={(event) =>
            setPicked(event.target.value as ReportCardsDtoLanguage)
          }
        >
          {LANGUAGES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`languages.${value}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <ul
        aria-label={t("sections")}
        className="flex flex-col divide-y rounded-lg border"
      >
        {sections.map((section) => (
          <SectionCards
            key={section.sectionId}
            definition={definition}
            section={section}
            language={language}
          />
        ))}
      </ul>
    </>
  )
}

function SectionCards({
  definition,
  section,
  language,
}: {
  definition: ResultDefinitionViewDto
  section: SectionReportCardsDto
  language: ReportCardsDtoLanguage
}) {
  const t = useTranslations("exams.cards")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const { sectionName: name, students, made, outdated, lastMadeAt } = section
  const [jobId, setJobId] = useState<string | null>(null)
  const label = t("job", {
    className: definition.schoolClass?.name ?? "",
    section: name,
  })

  const start = useMutation({
    mutationFn: () =>
      resultDefinitionReportCards(definition.id, {
        sectionId: section.sectionId,
        language,
      }),
    onSuccess: (job) => {
      setJobId(job.id)
      // Also told when the user has moved on to another page.
      trackJob({ id: job.id, label })
    },
    onError: (error) => {
      const changed = isApiError(error) && error.status === 409
      if (changed) void invalidateApi(queryClient, "/api/result-definitions")
      toast.add({
        title: changed ? t("changed") : ta(apiErrorMessage(error)),
        type: "error",
      })
    },
  })

  const job = useJob(jobId)
  const state = job.data?.status
  const ended = state === "succeeded" || state === "failed"
  useEffect(() => {
    if (ended) {
      void invalidateApi(queryClient, "/api/result-definitions", "/api/results")
    }
  }, [ended, queryClient])
  const running = start.isPending || (jobId !== null && !ended && !job.error)
  const complete = made === students

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5 text-sm">
          <h2 className="text-base font-medium">
            {t("section", { section: name })}
          </h2>
          <p className="text-muted-foreground">
            {[
              t("students", { count: students }),
              made === 0
                ? t("noneMade")
                : complete && lastMadeAt
                  ? t("allMade", { date: f.date(lastMadeAt) })
                  : t("someMade", {
                      made: f.number(made),
                      total: f.number(students),
                    }),
            ].join(" · ")}
          </p>
          {outdated > 0 && <p>{t("outdated", { count: outdated })}</p>}
          {section.withoutRemarks > 0 && (
            <p>{t("withoutRemarks", { count: section.withoutRemarks })}</p>
          )}
        </div>
        <Button
          variant={complete && !outdated ? "outline" : "default"}
          focusableWhenDisabled
          className="data-disabled:cursor-default data-disabled:opacity-50"
          disabled={running || !definition.status.current}
          aria-label={t(made ? "againFor" : "makeFor", { section: name })}
          onClick={() => start.mutate()}
        >
          {t(made ? "again" : "make")}
        </Button>
      </div>
      {jobId && <JobProgress jobId={jobId} label={label} />}
    </li>
  )
}
