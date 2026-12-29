"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"

import type { MarkGridViewDto, MarkSheetAction } from "~/api/generated/model"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { Button } from "~/components/ui/button"

import { useSheetStep } from "../use-sheet-step"

/**
 * The next steps of a mark sheet the user may take (PRD 6.9: submit,
 * verify, approve, reopen with a reason). The backend lists them
 * (`actions`); each is asked again in a dialog.
 */
export function SheetActions({
  grid,
  saving,
  onSubmit,
}: {
  grid: MarkGridViewDto
  /** Marks aren't all saved yet: submitting waits. */
  saving: boolean
  /** Whether the marks are complete; shows what is missing if not. */
  onSubmit: () => boolean
}) {
  const t = useTranslations("exams.marks.workflow")
  // The action stays while the dialog closes, so its text doesn't change.
  const [asking, setAsking] = useState<{
    open: boolean
    action: MarkSheetAction
  }>({ open: false, action: "submit" })
  const close = () => setAsking((s) => ({ ...s, open: false }))
  const step = useSheetStep(grid.sheet.examId, close)
  if (grid.actions.length === 0 && !asking.open) return null

  const { action } = asking
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {grid.actions.map((next) => (
          <Button
            key={next}
            variant={next === "reopen" ? "outline" : "default"}
            disabled={next === "submit" && saving}
            onClick={() => {
              if (next === "submit" && !onSubmit()) return
              step.reset()
              setAsking({ open: true, action: next })
            }}
          >
            {t(`actions.${next}`)}
          </Button>
        ))}
      </div>
      <ConfirmDialog
        open={asking.open}
        onOpenChange={(open) => setAsking((s) => ({ ...s, open }))}
        destructive={false}
        title={t(`confirm.${action}.title`, {
          subject: grid.sheet.subjectName,
        })}
        description={t(`confirm.${action}.description`)}
        confirmLabel={t(`actions.${action}`)}
        reason={
          action === "reopen"
            ? { label: t("reason"), placeholder: t("reasonExample") }
            : undefined
        }
        pending={step.pending}
        error={step.error}
        onConfirm={(reason) =>
          step.run({ action, sheetIds: [grid.sheet.id], reason })
        }
      />
    </>
  )
}
