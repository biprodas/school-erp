"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import {
  UpdatePromotionItemDtoOutcome as Outcome,
  type PromotionBatchItem,
  type UpdatePromotionItemDto,
} from "~/api/generated/model"
import {
  promotionCommit,
  promotionRemove,
  promotionRollback,
  promotionUpdateItem,
  usePromotionPreview,
} from "~/api/generated/tenant-promotions"
import { useSectionFindAll } from "~/api/generated/tenant-sections"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { JobProgress, useJob } from "~/features/jobs/jobs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { BatchStatusBadge } from "./batch-status"

const OUTCOMES = Object.values(Outcome)
const DAY_MS = 24 * 60 * 60 * 1000
const PROBLEMS = ["NO_SECTION", "ROLL_REPEATED", "ALREADY_ENROLLED"] as const

type Problem = { itemId: string; code: string }

/**
 * One class's promotion: the count per outcome and every student with
 * where they go. While a draft, each student's outcome, next section and
 * new roll can be changed (saved at once); then it is committed as a job.
 * A committed batch rolls back within 24 hours.
 */
export function PromotionBatchView({
  batchId,
  onClose,
}: {
  batchId: string
  onClose: () => void
}) {
  const t = useTranslations("students.promotions")
  const to = useTranslations("students.promotions.outcomes")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()

  const query = usePromotionPreview(batchId, { query: { retry: false } })
  const batch = query.data
  const sections = useSectionFindAll(
    { academicYearId: batch?.toYearId ?? "", limit: 100 },
    { query: { enabled: !!batch } }
  )

  // When the page opened: the rollback offer is for the next 24 hours.
  const [openedAt] = useState(() => Date.now())
  const [jobId, setJobId] = useState<string | null>(null)
  const job = useJob(jobId)
  const [problems, setProblems] = useState<Problem[]>([])
  const [confirm, setConfirm] = useState<
    "commit" | "rollback" | "discard" | null
  >(null)

  const refresh = () =>
    invalidateApi(queryClient, "/api/promotions", "/api/students")

  // The commit job finished: show the committed batch (or the failure).
  const jobStatus = job.data?.status
  useEffect(() => {
    if (jobStatus === "succeeded" || jobStatus === "failed") void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobStatus])

  const update = useMutation({
    mutationFn: ({
      itemId,
      body,
    }: {
      itemId: string
      body: UpdatePromotionItemDto
    }) => promotionUpdateItem(batchId, itemId, body),
    onSuccess: async (_item, { itemId }) => {
      setProblems((list) => list.filter((p) => p.itemId !== itemId))
      await invalidateApi(queryClient, `/api/promotions/batches/${batchId}`)
    },
    onError: (error) =>
      toast.add({
        title:
          isApiError(error) && error.code === "SECTION_NOT_IN_CLASS"
            ? t("errors.sectionNotInClass")
            : ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })

  const commit = useMutation({
    mutationFn: () => promotionCommit(batchId),
    onSuccess: (started) => {
      setConfirm(null)
      setProblems([])
      setJobId(started.id)
    },
    onError: (error) => {
      if (isApiError(error) && error.code === "PROMOTION_NOT_READY") {
        setProblems((error.details.problems as Problem[] | undefined) ?? [])
        setConfirm(null)
      }
    },
  })
  const rollback = useMutation({
    mutationFn: () => promotionRollback(batchId),
    onSuccess: async () => {
      setConfirm(null)
      await refresh()
      toast.add({ title: t("rolledBack"), type: "success", timeout: 4000 })
    },
  })
  const discard = useMutation({
    mutationFn: () => promotionRemove(batchId),
    onSuccess: async () => {
      await refresh()
      toast.add({ title: t("discarded"), type: "success", timeout: 4000 })
      onClose()
    },
  })

  const back = (
    <Button variant="ghost" className="self-start" onClick={onClose}>
      <ArrowLeftIcon data-icon="inline-start" />
      {t("allPromotions")}
    </Button>
  )

  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        {back}
        <p>{ta(apiErrorMessage(query.error))}</p>
      </div>
    )
  }
  if (!batch) return <Skeleton className="h-64" />

  const draft = batch.status === "draft"
  const mayEdit = draft && can(permissions, "promotions:create")
  const committing =
    !!jobId && jobStatus !== "succeeded" && jobStatus !== "failed"
  const rollbackOpen =
    batch.status === "committed" &&
    !!batch.committedAt &&
    openedAt - new Date(batch.committedAt).getTime() < DAY_MS
  const sectionsOf = (classId: string | null) =>
    (sections.data?.items ?? []).filter((s) => s.classId === classId)
  const problemOf = (itemId: string) =>
    problems.find((p) => p.itemId === itemId)?.code

  const errorText = (error: unknown, codes: Record<string, string>) =>
    error
      ? (isApiError(error) && codes[error.code]) || ta(apiErrorMessage(error))
      : null

  return (
    <div className="flex flex-col gap-4">
      {back}
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold">
            {t("batchTitle", {
              className: batch.schoolClass?.name ?? "",
              from: batch.fromYear?.name ?? "",
              to: batch.toYear?.name ?? "",
            })}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <BatchStatusBadge status={batch.status} />
            {batch.committedAt && (
              <span>
                {t("committedAt", { when: f.dateTime(batch.committedAt) })}
              </span>
            )}
          </p>
          <p className="flex flex-wrap gap-2 text-sm">
            {OUTCOMES.map((o) => (
              <Badge key={o} variant="outline">
                {t("summaryItem", {
                  outcome: to(o),
                  count: f.number(batch.summary[o]),
                })}
              </Badge>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {draft && can(permissions, "promotions:commit") && (
            <Button
              disabled={committing}
              onClick={() => {
                commit.reset()
                setConfirm("commit")
              }}
            >
              {t("commit")}
            </Button>
          )}
          {draft && can(permissions, "promotions:delete") && (
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={committing}
              onClick={() => {
                discard.reset()
                setConfirm("discard")
              }}
            >
              {t("discard")}
            </Button>
          )}
          {rollbackOpen && can(permissions, "promotions:commit") && (
            <Button
              variant="outline"
              onClick={() => {
                rollback.reset()
                setConfirm("rollback")
              }}
            >
              {t("rollback")}
            </Button>
          )}
        </div>
      </section>

      {jobId && <JobProgress jobId={jobId} label={t("committing")} />}
      {problems.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {t("notReady", { count: problems.length })}
        </p>
      )}
      {commit.error && problems.length === 0 && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(commit.error))}
        </p>
      )}
      {draft && (
        <p className="text-sm text-muted-foreground">{t("draftHint")}</p>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <caption className="sr-only">{t("itemsCaption")}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>{t("student")}</TableHead>
              <TableHead>{t("now")}</TableHead>
              <TableHead>{t("outcome")}</TableHead>
              <TableHead>{t("nextSection")}</TableHead>
              <TableHead className="w-28">{t("newRoll")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {batch.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                editable={mayEdit && !committing}
                sections={sectionsOf(item.toClassId)}
                problem={problemOf(item.id)}
                onChange={(body) => update.mutate({ itemId: item.id, body })}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={confirm === "commit"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("commitTitle")}
        description={t("commitDescription", {
          to: batch.toYear?.name ?? "",
        })}
        confirmLabel={t("commit")}
        destructive={false}
        pending={commit.isPending}
        error={
          commit.error && problems.length === 0
            ? ta(apiErrorMessage(commit.error))
            : null
        }
        onConfirm={() => commit.mutate()}
      />
      <ConfirmDialog
        open={confirm === "rollback"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("rollbackTitle")}
        description={t("rollbackDescription")}
        confirmLabel={t("rollback")}
        pending={rollback.isPending}
        error={errorText(rollback.error, {
          ROLLBACK_WINDOW_PASSED: t("errors.windowPassed"),
          PROMOTION_IN_USE: t("errors.inUse"),
        })}
        onConfirm={() => rollback.mutate()}
      />
      <ConfirmDialog
        open={confirm === "discard"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("discardTitle")}
        description={t("discardDescription")}
        confirmLabel={t("discard")}
        pending={discard.isPending}
        error={errorText(discard.error, {})}
        onConfirm={() => discard.mutate()}
      />
    </div>
  )
}

function ItemRow({
  item,
  editable,
  sections,
  problem,
  onChange,
}: {
  item: PromotionBatchItem
  editable: boolean
  sections: { id: string; name: string }[]
  problem: string | undefined
  onChange: (body: UpdatePromotionItemDto) => void
}) {
  const t = useTranslations("students.promotions")
  const to = useTranslations("students.promotions.outcomes")
  const [roll, setRoll] = useState(item.newRoll ?? "")
  // A saved change (or another override) brings a new roll.
  const [seen, setSeen] = useState(item.newRoll)
  if (item.newRoll !== seen) {
    setSeen(item.newRoll)
    setRoll(item.newRoll ?? "")
  }
  const graduating = item.outcome === "graduate"
  const name = item.student?.fullName ?? ""
  const now = item.enrollment
    ? [item.enrollment.section?.name, item.enrollment.rollNo]
        .filter(Boolean)
        .join(" · ")
    : "—"

  return (
    <TableRow data-problem={problem ? "" : undefined}>
      <TableCell>
        <span className="flex flex-col">
          <Link
            href={`/app/students/${item.studentId}`}
            className="font-medium hover:underline"
          >
            {name}
          </Link>
          <span className="text-sm text-muted-foreground">
            {item.student?.admissionNumber}
          </span>
          <span className="flex flex-wrap gap-1">
            {item.overridden && (
              <Badge variant="secondary">{t("changedByHand")}</Badge>
            )}
            {problem && (
              <Badge variant="destructive">
                {PROBLEMS.includes(problem as (typeof PROBLEMS)[number])
                  ? t(`problems.${problem as (typeof PROBLEMS)[number]}`)
                  : problem}
              </Badge>
            )}
          </span>
        </span>
      </TableCell>
      <TableCell>{now}</TableCell>
      <TableCell>
        {editable ? (
          <NativeSelect
            aria-label={t("outcomeOf", { name })}
            value={item.outcome}
            onChange={(e) => onChange({ outcome: e.target.value as Outcome })}
          >
            {OUTCOMES.map((o) => (
              <NativeSelectOption key={o} value={o}>
                {to(o)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          to(item.outcome)
        )}
      </TableCell>
      <TableCell>
        {graduating ? (
          "—"
        ) : editable ? (
          <NativeSelect
            aria-label={t("sectionOf", { name })}
            value={item.toSectionId ?? ""}
            onChange={(e) =>
              e.target.value && onChange({ toSectionId: e.target.value })
            }
          >
            {!item.toSectionId && (
              <NativeSelectOption value="">{t("noSection")}</NativeSelectOption>
            )}
            {sections.map((s) => (
              <NativeSelectOption key={s.id} value={s.id}>
                {t("classSection", {
                  className: item.toClass?.name ?? "",
                  section: s.name,
                })}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : item.toSection ? (
          t("classSection", {
            className: item.toClass?.name ?? "",
            section: item.toSection.name,
          })
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell>
        {graduating ? (
          "—"
        ) : editable ? (
          <Input
            aria-label={t("rollOf", { name })}
            value={roll}
            maxLength={40}
            onChange={(e) => setRoll(e.target.value)}
            onBlur={() => {
              const next = roll.trim()
              if (next !== (item.newRoll ?? "")) {
                onChange({ newRoll: next || null })
              }
            }}
          />
        ) : (
          item.newRoll || "—"
        )}
      </TableCell>
    </TableRow>
  )
}
