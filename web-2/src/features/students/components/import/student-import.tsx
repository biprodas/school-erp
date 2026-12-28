"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState } from "react"

import {
  CommitImportDtoMode as ImportMode,
  type ImportBatch,
  type ImportRow,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  importCommit,
  importStart,
  useImportFindOne,
} from "~/api/generated/tenant-imports"
import { FileDrop } from "~/components/file-drop"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Label } from "~/components/ui/label"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { JobProgress, pollDelay } from "~/features/jobs/jobs"
import { SessionPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

const RUNNING = ["uploaded", "validating", "committing"]

/**
 * `/app/students/import` (PRD 6.2): download the template, upload it for
 * a session, see each row's problems by row number, then save as a job
 * (every row or nothing, or only the good rows) and see who was added.
 * The import being worked on is in the URL (`?import=`), so a reload or a
 * shared link comes back to it.
 */
export function StudentImport() {
  const [importId, setImportId] = useQueryState("import", parseAsString)
  const [job, setJob] = useState<{ id: string; kind: "check" | "save" } | null>(
    null
  )

  return importId ? (
    <ImportProgress
      importId={importId}
      job={job}
      onCommitted={(jobId) => setJob({ id: jobId, kind: "save" })}
      onRestart={() => {
        setJob(null)
        void setImportId(null)
      }}
    />
  ) : (
    <UploadStep
      onUploaded={(batch, jobId) => {
        setJob({ id: jobId, kind: "check" })
        void setImportId(batch.id)
      }}
    />
  )
}

function UploadStep({
  onUploaded,
}: {
  onUploaded: (batch: ImportBatch, jobId: string) => void
}) {
  const t = useTranslations("students.import")
  const ta = useTranslations("apiErrors")
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [sessionId, setSessionId] = useState<string | null>(null)
  const session = sessionId ?? current.data?.id ?? null
  const [mode, setMode] = useState<ImportMode>(ImportMode.all_or_nothing)

  const upload = useMutation({
    mutationFn: (file: File) =>
      importStart({
        file,
        type: "students",
        mode,
        ...(session && { academicYearId: session }),
      }),
    onSuccess: (result) => onUploaded(result.import, result.job.id),
  })
  const code = isApiError(upload.error) ? upload.error.code : null

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
        <li>{t("step1")}</li>
        <li>{t("step2")}</li>
        <li>{t("step3")}</li>
      </ol>
      <a
        href="/api/imports/templates/students"
        download
        className={buttonVariants({
          variant: "outline",
          className: "self-start",
        })}
      >
        <DownloadIcon data-icon="inline-start" />
        {t("downloadTemplate")}
      </a>
      <SessionPicker
        className="sm:w-64"
        label={t("session")}
        value={session}
        onChange={setSessionId}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("modeLabel")}</legend>
        <RadioGroup
          value={mode}
          onValueChange={(value) => setMode(value as ImportMode)}
          className="flex flex-col gap-2"
        >
          {Object.values(ImportMode).map((value) => (
            <Label
              key={value}
              className="flex items-start gap-2 text-sm font-normal"
            >
              <RadioGroupItem value={value} className="mt-0.5" />
              <span>{t(`modes.${value}`)}</span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>
      <FileDrop
        purpose="import"
        label={t("chooseFile")}
        onFile={(file) => upload.mutate(file)}
        uploading={upload.isPending}
        disabled={!session}
        error={
          upload.error
            ? code === "NO_CURRENT_SESSION"
              ? t("noSession")
              : ta(apiErrorMessage(upload.error))
            : null
        }
      />
    </div>
  )
}

function ImportProgress({
  importId,
  job,
  onCommitted,
  onRestart,
}: {
  importId: string
  job: { id: string; kind: "check" | "save" } | null
  onCommitted: (jobId: string) => void
  onRestart: () => void
}) {
  const t = useTranslations("students.import")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()

  const query = useImportFindOne(importId, {
    query: {
      retry: false,
      refetchInterval: (q) =>
        !q.state.data || RUNNING.includes(q.state.data.status)
          ? pollDelay(Math.max(q.state.dataUpdateCount - 1, 0))
          : false,
    },
  })
  const batch = query.data

  const commit = useMutation({
    mutationFn: (mode: ImportMode) => importCommit(importId, { mode }),
    onSuccess: async (started) => {
      onCommitted(started.id)
      await invalidateApi(queryClient, `/api/imports/${importId}`)
    },
  })

  const restart = (
    <Button variant="outline" onClick={onRestart}>
      {t("startAgain")}
    </Button>
  )

  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>{ta(apiErrorMessage(query.error))}</p>
        {restart}
      </div>
    )
  }
  if (!batch) return <Skeleton className="h-40" />

  const totals = batch.totals
  const problems = batch.rows.filter((r) => r.errors.length > 0)

  if (batch.status === "uploaded" || batch.status === "validating") {
    return job?.kind === "check" ? (
      <JobProgress jobId={job.id} label={t("checking")} />
    ) : (
      <p role="status">{t("checking")}</p>
    )
  }
  if (batch.status === "committing") {
    return job?.kind === "save" ? (
      <JobProgress jobId={job.id} label={t("saving")} />
    ) : (
      <p role="status">{t("saving")}</p>
    )
  }

  if (batch.status === "failed") {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-destructive">
          {t("failed", { reason: batch.failure ?? "" })}
        </p>
        {problems.length > 0 && <RowProblems rows={problems} />}
        {restart}
      </div>
    )
  }

  if (batch.status === "done") {
    const added = batch.rows.filter((r) => r.status === "committed")
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-lg font-medium">
          {t("doneSummary", {
            added: f.number(totals?.committed ?? added.length),
            skipped: f.number(totals?.skipped ?? 0),
          })}
        </p>
        {added.length > 0 && (
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {added.map((row) => (
              <li key={row.row}>
                <Link
                  href={`/app/students/${String(row.result?.studentId)}`}
                  className="hover:underline"
                >
                  {rowName(row)}
                </Link>{" "}
                <span className="text-muted-foreground">
                  {t("studentId", { id: String(row.result?.admissionNumber) })}
                </span>
              </li>
            ))}
          </ul>
        )}
        {problems.length > 0 && <RowProblems rows={problems} />}
        <div className="flex flex-wrap gap-2">
          <Link href="/app/students" className={buttonVariants()}>
            {t("toDirectory")}
          </Link>
          {restart}
        </div>
      </div>
    )
  }

  // Validated: the preview.
  const valid = totals?.valid ?? 0
  const invalid = totals?.invalid ?? 0
  const commitCode = isApiError(commit.error) ? commit.error.code : null
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-lg font-medium">
        {t("checked", {
          rows: f.number(totals?.rows ?? 0),
          valid: f.number(valid),
          invalid: f.number(invalid),
        })}
      </p>
      {invalid > 0 ? (
        <RowProblems rows={problems} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("allGood")}</p>
      )}
      {commit.error && (
        <p role="alert" className="text-sm text-destructive">
          {commitCode === "IMPORT_HAS_ERRORS"
            ? t("hasErrors")
            : commitCode === "IMPORT_EMPTY"
              ? t("nothingValid")
              : ta(apiErrorMessage(commit.error))}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {invalid === 0 && valid > 0 && (
          <Button
            disabled={commit.isPending}
            onClick={() => commit.mutate(ImportMode.all_or_nothing)}
          >
            {t("importAll", { count: valid })}
          </Button>
        )}
        {invalid > 0 && valid > 0 && (
          <Button
            disabled={commit.isPending}
            onClick={() => commit.mutate(ImportMode.valid_only)}
          >
            {t("importValid", { count: valid })}
          </Button>
        )}
        {restart}
      </div>
      {invalid > 0 && (
        <p className="text-sm text-muted-foreground">{t("fixAndRetry")}</p>
      )}
    </div>
  )
}

const rowName = (row: ImportRow) =>
  [row.values.firstName, row.values.lastName]
    .filter((part) => typeof part === "string" && part)
    .join(" ")

/** Each row with problems: its Excel row number, the column and why. */
function RowProblems({ rows }: { rows: ImportRow[] }) {
  const t = useTranslations("students.import")
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <caption className="sr-only">{t("problemsCaption")}</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">{t("row")}</TableHead>
            <TableHead>{t("student")}</TableHead>
            <TableHead>{t("problems")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.row}>
              <TableCell className="tabular-nums">{row.row}</TableCell>
              <TableCell>{rowName(row) || "—"}</TableCell>
              <TableCell>
                <ul className="flex flex-col gap-1">
                  {row.errors.map((error, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      {error.column && (
                        <Badge variant="outline">{error.column}</Badge>
                      )}
                      <span>{error.message}</span>
                    </li>
                  ))}
                </ul>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
