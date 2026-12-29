"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"

import { useExamMarkSheets } from "~/api/generated/tenant-exams"
import { buttonVariants } from "~/components/ui/button"
import { Progress } from "~/components/ui/progress"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { boardHref, isDone, stageOf, STAGES } from "../sheets"
import { useStageLabel } from "./stage-badge"

/** On an open exam: how far its mark sheets are, and the way to them. */
export function SheetProgress({ examId }: { examId: string }) {
  const t = useTranslations("exams.marks.board")
  const f = useSchoolFormat()
  const label = useStageLabel()
  const { data: sheets } = useExamMarkSheets(examId)
  // A summary only: while it loads or fails the page works without it.
  if (!sheets?.length) return null
  const done = sheets.filter(isDone).length
  return (
    <section
      aria-labelledby="sheet-progress"
      className="flex flex-wrap items-center gap-4 rounded-xl border p-4"
    >
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5">
        <h2 id="sheet-progress" className="font-medium">
          {t("title")}
        </h2>
        <p id="sheets-done" className="text-sm">
          {t("done", {
            done: f.number(done),
            total: f.number(sheets.length),
          })}
        </p>
        <Progress
          aria-labelledby="sheets-done"
          value={done}
          max={sheets.length}
        />
        <p className="text-sm text-muted-foreground">
          {STAGES.map((stage) => ({
            stage,
            count: sheets.filter((s) => stageOf(s) === stage).length,
          }))
            .filter((s) => s.count > 0)
            .map((s) =>
              t("stage", { stage: label(s.stage), count: f.number(s.count) })
            )
            .join(" · ")}
        </p>
      </div>
      <Link
        href={boardHref(examId)}
        className={buttonVariants({ variant: "outline" })}
      >
        {t("open")}
      </Link>
    </section>
  )
}
