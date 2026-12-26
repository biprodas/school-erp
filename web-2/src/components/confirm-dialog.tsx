"use client"

import { useTranslations } from "next-intl"
import { useId, useState, type ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog"
import { Textarea } from "~/components/ui/textarea"

/**
 * Asks before a destructive or recorded action (delete, cancel a receipt,
 * change a status). With `reason`, the person must write why; the text
 * goes to `onConfirm`. The dialog stays open while `onConfirm` runs, so a
 * failure can be shown in it (`error`).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = true,
  reason,
  pending,
  error,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  confirmLabel: string
  destructive?: boolean
  /** Ask for a reason, with this label. */
  reason?: { label: string; placeholder?: string }
  pending?: boolean
  error?: string | null
  onConfirm: (reason: string) => void | Promise<void>
}) {
  const t = useTranslations("forms")
  const id = useId()
  const [text, setText] = useState("")
  const missingReason = !!reason && text.trim() === ""

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return
        if (!next) setText("")
        onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && (
            <AlertDialogDescription>{description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        {reason && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className="text-sm font-medium">
              {reason.label}
            </label>
            <Textarea
              id={id}
              value={text}
              placeholder={reason.placeholder}
              onChange={(event) => setText(event.target.value)}
              maxLength={500}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {t("cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={pending || missingReason}
            onClick={() => void onConfirm(text.trim())}
          >
            {pending ? t("working") : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
