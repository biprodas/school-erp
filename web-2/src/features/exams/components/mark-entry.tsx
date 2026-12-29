"use client"

import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryStates } from "nuqs"

import type { MarkGridSheetDto } from "~/api/generated/model"
import {
  useExamFindAll,
  useExamMarkSheets,
  useMarkSheetGrid,
} from "~/api/generated/tenant-exams"
import { useLeaveGuard } from "~/components/forms/unsaved-changes"
import { NoAccess } from "~/components/no-access"
import { StatusBadge } from "~/components/status-badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { boardHref, REVIEW_KEYS, SHEET_KEYS } from "../sheets"
import { MarkGrid } from "./mark-grid"
import { SheetBoard } from "./sheet-board"

/**
 * `/app/exams/marks` (PRD 6.9 mark entry): the sheets of an open exam the
 * user fills in (a teacher's own subjects) or checks and approves (all of
 * them), then one sheet's grid. Both are in the URL; the dashboard links
 * straight to a sheet.
 */
export function MarkEntry() {
  const permissions = usePermissions()
  const [{ exam, sheet }, setWhere] = useQueryStates({
    exam: parseAsString,
    sheet: parseAsString,
  })
  if (!allows(permissions, { permission: SHEET_KEYS })) return <NoAccess />
  return sheet ? (
    <Sheet key={sheet} id={sheet} />
  ) : (
    <Board examId={exam} onExam={(id) => void setWhere({ exam: id })} />
  )
}

function Problem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations("exams.marks")
  const ta = useTranslations("apiErrors")
  return (
    <div role="alert" className="flex flex-col items-start gap-2 text-sm">
      <p>{ta(apiErrorMessage(error))}</p>
      <Button variant="outline" onClick={onRetry}>
        {t("retry")}
      </Button>
    </div>
  )
}

const Note = ({ children }: { children: string }) => (
  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
    {children}
  </p>
)

function Loading() {
  const t = useTranslations("exams.marks")
  return (
    <div role="status" aria-label={t("loading")}>
      <Skeleton className="h-48" />
    </div>
  )
}

function Board({
  examId,
  onExam,
}: {
  examId: string | null
  onExam: (id: string) => void
}) {
  const t = useTranslations("exams.marks")
  const permissions = usePermissions()
  const exams = useExamFindAll({ status: "open", limit: 100 })
  const open = exams.data?.items ?? []
  const chosen = open.find((e) => e.id === examId) ?? open[0]
  const sheets = useExamMarkSheets(chosen?.id ?? "", undefined, {
    query: { enabled: !!chosen },
  })

  if (exams.error) {
    return <Problem error={exams.error} onRetry={() => void exams.refetch()} />
  }
  if (!exams.data) return <Loading />
  if (!chosen) return <Note>{t("noExams")}</Note>

  // Teachers see their own subjects; who checks and approves sees them all.
  const reviews = allows(permissions, { permission: REVIEW_KEYS })
  const shown = (sheets.data ?? []).filter((s) => reviews || s.canEnter)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="marks-exam">{t("exam")}</Label>
        <NativeSelect
          id="marks-exam"
          className="w-full sm:w-72"
          value={chosen.id}
          onChange={(event) => onExam(event.target.value)}
        >
          {open.map((e) => (
            <NativeSelectOption key={e.id} value={e.id}>
              {e.academicYear
                ? t("examOf", { name: e.name, session: e.academicYear.name })
                : e.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {sheets.error ? (
        <Problem error={sheets.error} onRetry={() => void sheets.refetch()} />
      ) : !sheets.data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <Note>{reviews ? t("noSheetsYet") : t("noSheets")}</Note>
      ) : (
        <SheetBoard key={chosen.id} examId={chosen.id} sheets={shown} />
      )}
    </div>
  )
}

function Sheet({ id }: { id: string }) {
  const t = useTranslations("exams.marks")
  const guard = useLeaveGuard()
  const query = useMarkSheetGrid(id, { query: { retry: false } })
  const grid = query.data
  const back = grid ? boardHref(grid.sheet.examId) : "/app/exams/marks"
  const code = isApiError(query.error) ? query.error.code : null
  const missing =
    isApiError(query.error) && [400, 404].includes(query.error.status)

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
        {t("allSheets")}
      </Link>
      {grid ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
              {grid.sheet.subjectName}
              <StatusBadge status={grid.sheet.status} />
            </h2>
            <p className="text-sm text-muted-foreground">
              {[
                t("sectionName", {
                  className: grid.sheet.className,
                  section: grid.sheet.sectionName,
                }),
                grid.sheet.examName,
                grid.gradingSystem.name,
              ].join(" · ")}
            </p>
            <History sheet={grid.sheet} />
            {grid.sheet.status === "draft" && grid.sheet.reopenReason && (
              <p className="text-sm">
                {t("reopened", { reason: grid.sheet.reopenReason })}
              </p>
            )}
          </div>
          <MarkGrid grid={grid} />
        </>
      ) : code === "NO_GRADING_SYSTEM" ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p>{t("noGrading")}</p>
          <Link href="/app/exams/grading" className="underline">
            {t("setUpGrading")}
          </Link>
        </div>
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

/** When the sheet was submitted, verified and approved. */
function History({ sheet }: { sheet: MarkGridSheetDto }) {
  const t = useTranslations("exams.marks.history")
  const f = useSchoolFormat()
  if (sheet.status === "draft") return null
  const steps = [
    sheet.submittedAt && t("submitted", { at: f.dateTime(sheet.submittedAt) }),
    sheet.verifiedAt && t("verified", { at: f.dateTime(sheet.verifiedAt) }),
    sheet.approvedAt && t("approved", { at: f.dateTime(sheet.approvedAt) }),
  ].filter(Boolean)
  return <p className="text-sm text-muted-foreground">{steps.join(" · ")}</p>
}
