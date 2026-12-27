"use client"

import { AlertCircleIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type FormEvent, type ReactNode } from "react"

import { ConfirmDialog } from "~/components/confirm-dialog"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"

import { useUnsavedChanges } from "./unsaved-changes"

/** What the sheet needs of a `useMutationForm` result. */
interface SheetForm {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  isDirty: boolean
  pending: boolean
  rootError: string | null
  discard: () => void
}

/**
 * Create and edit for small records (doc/frontend-feature-plan.md F0): a
 * side panel holding a `useMutationForm` form, with Save and Cancel.
 * Closing it with unsaved changes asks first, as does leaving the page.
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  form,
  submitLabel,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  form: SheetForm
  submitLabel: string
  /** The fields. */
  children: ReactNode
}) {
  const t = useTranslations("forms")
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  useUnsavedChanges(open && form.isDirty)

  function close() {
    form.discard()
    onOpenChange(false)
  }

  function requestClose() {
    if (form.pending) return
    if (form.isDirty) setConfirmDiscard(true)
    else close()
  }

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}
      >
        <SheetContent className="w-full gap-0 sm:max-w-md">
          <form
            noValidate
            onSubmit={form.onSubmit}
            className="flex h-full min-h-0 flex-col"
          >
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              {description && (
                <SheetDescription>{description}</SheetDescription>
              )}
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
              {children}
            </div>
            <SheetFooter className="border-t">
              {form.rootError && (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertDescription role="alert">
                    {form.rootError}
                  </AlertDescription>
                </Alert>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={requestClose}
                  disabled={form.pending}
                >
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={form.pending}>
                  {form.pending ? t("saving") : submitLabel}
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={t("unsaved.discardTitle")}
        description={t("unsaved.discardDescription")}
        confirmLabel={t("unsaved.discard")}
        onConfirm={() => {
          setConfirmDiscard(false)
          close()
        }}
      />
    </>
  )
}
