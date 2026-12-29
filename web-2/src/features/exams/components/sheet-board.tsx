"use client"

import { ChevronRightIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { MarkSheetListItemDto } from "~/api/generated/model"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Progress } from "~/components/ui/progress"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { isDone, sheetHref, stageOf, STAGES } from "../sheets"
import { useSheetStep } from "../use-sheet-step"
import { StageBadge, useStageLabel } from "./stage-badge"

const canApprove = (sheet: MarkSheetListItemDto) =>
  sheet.actions.includes("approve")

/**
 * An exam's mark sheets by section, each with where it stands: how far
 * the exam is, a filter by stage, and approving one, a section or every
 * sheet that is ready.
 */
export function SheetBoard({
  examId,
  sheets,
}: {
  examId: string
  sheets: MarkSheetListItemDto[]
}) {
  const t = useTranslations("exams.marks")
  const f = useSchoolFormat()
  const stageLabel = useStageLabel()
  const [wanted, setStage] = useQueryState(
    "stage",
    parseAsStringLiteral(STAGES)
  )
  const [picked, setPicked] = useState<readonly string[]>([])
  const [asking, setAsking] = useState({ open: false, count: 0 })
  const step = useSheetStep(examId, () => {
    setPicked([])
    setAsking((s) => ({ ...s, open: false }))
  })

  const stages = STAGES.map((stage) => ({
    stage,
    count: sheets.filter((s) => stageOf(s) === stage).length,
  })).filter((s) => s.count > 0)
  // A filter left with no sheets (the last one moved on) shows all.
  const stage = stages.some((s) => s.stage === wanted) ? wanted : null
  const shown = stage ? sheets.filter((s) => stageOf(s) === stage) : sheets
  const sections = [...new Set(shown.map((s) => s.sectionId))].map((id) => ({
    id,
    items: shown.filter((s) => s.sectionId === id),
    all: sheets.filter((s) => s.sectionId === id),
  }))
  // Only what is on screen and can still be approved counts as picked.
  const ready = shown.filter(canApprove).map((s) => s.id)
  const chosen = ready.filter((id) => picked.includes(id))
  const done = sheets.filter(isDone).length

  const pick = (ids: string[], on: boolean) =>
    setPicked((now) =>
      on
        ? [...new Set([...now, ...ids])]
        : now.filter((id) => !ids.includes(id))
    )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex max-w-md flex-col gap-1.5">
          <p id="sheets-done" className="text-sm">
            {t("board.done", {
              done: f.number(done),
              total: f.number(sheets.length),
            })}
          </p>
          <Progress
            aria-labelledby="sheets-done"
            value={done}
            max={sheets.length}
          />
        </div>
        <div
          role="group"
          aria-label={t("board.filter")}
          className="flex flex-wrap gap-2"
        >
          <Button
            size="sm"
            variant={stage === null ? "secondary" : "outline"}
            aria-pressed={stage === null}
            onClick={() => void setStage(null)}
          >
            {t("board.all", { count: f.number(sheets.length) })}
          </Button>
          {stages.map((s) => (
            <Button
              key={s.stage}
              size="sm"
              variant={stage === s.stage ? "secondary" : "outline"}
              aria-pressed={stage === s.stage}
              onClick={() => void setStage(s.stage)}
            >
              {t("board.stage", {
                stage: stageLabel(s.stage),
                count: f.number(s.count),
              })}
            </Button>
          ))}
        </div>
      </div>

      {ready.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background p-3">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={chosen.length === ready.length}
              indeterminate={chosen.length > 0 && chosen.length < ready.length}
              onCheckedChange={(on) => pick(ready, on)}
            />
            {t("board.pickReady", { count: ready.length })}
          </label>
          <Button
            disabled={chosen.length === 0}
            onClick={() => {
              step.reset()
              setAsking({ open: true, count: chosen.length })
            }}
          >
            {chosen.length === 0
              ? t("workflow.actions.approve")
              : t("board.approve", { count: chosen.length })}
          </Button>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {sections.map(({ id, items, all }) => (
          <section
            key={id}
            aria-labelledby={`section-${id}`}
            className="flex flex-col rounded-xl border"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b px-4 py-3">
              <h2 id={`section-${id}`} className="font-medium">
                {t("sectionName", {
                  className: items[0].className,
                  section: items[0].sectionName,
                })}
              </h2>
              <span className="text-sm text-muted-foreground">
                {t("board.sectionDone", {
                  done: f.number(all.filter(isDone).length),
                  total: f.number(all.length),
                })}
              </span>
            </div>
            <ul className="divide-y">
              {items.map((sheet) => (
                <li key={sheet.id} className="flex items-center">
                  {canApprove(sheet) && (
                    <Checkbox
                      className="ml-4"
                      aria-label={t("board.pick", {
                        subject: sheet.subjectName,
                        className: sheet.className,
                        section: sheet.sectionName,
                      })}
                      checked={chosen.includes(sheet.id)}
                      onCheckedChange={(on) => pick([sheet.id], on)}
                    />
                  )}
                  <Link
                    href={sheetHref(examId, sheet.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>{sheet.subjectName}</span>
                      {sheet.status === "draft" && sheet.reopenReason && (
                        <span className="text-sm break-words text-muted-foreground">
                          {t("reopened", { reason: sheet.reopenReason })}
                        </span>
                      )}
                    </span>
                    <StageBadge stage={stageOf(sheet)} />
                    <ChevronRightIcon
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <ConfirmDialog
        open={asking.open}
        onOpenChange={(open) => setAsking((s) => ({ ...s, open }))}
        destructive={false}
        title={t("board.approveTitle", { count: asking.count })}
        description={t("workflow.confirm.approve.description")}
        confirmLabel={t("workflow.actions.approve")}
        pending={step.pending}
        error={step.error}
        onConfirm={() => step.run({ action: "approve", sheetIds: chosen })}
      />
    </div>
  )
}
