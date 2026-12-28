"use client"

import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { PortalSlipDto } from "~/api/generated/model"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/**
 * "Sign-in slip" for a student or guardian with a portal account: asks
 * first (a new slip ends the old one), then shows the sign-in and the
 * one-time password once, to print or copy.
 */
export function PortalSlipButton({
  name,
  issue,
  variant = "outline",
  size,
}: {
  name: string
  issue: () => Promise<PortalSlipDto>
  variant?: "outline" | "ghost"
  size?: "sm"
}) {
  const t = useTranslations("students.slip")
  const ta = useTranslations("apiErrors")
  const [asking, setAsking] = useState(false)
  const [slip, setSlip] = useState<PortalSlipDto | null>(null)

  const mutation = useMutation({
    mutationFn: issue,
    onSuccess: (result) => {
      setAsking(false)
      setSlip(result)
    },
  })

  const code = isApiError(mutation.error) ? mutation.error.code : null
  const error = mutation.error
    ? code === "PASSWORD_ALREADY_SET"
      ? t("ownPassword", { name })
      : code === "NO_PORTAL_ACCOUNT"
        ? t("noAccount", { name })
        : ta(apiErrorMessage(mutation.error))
    : null

  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => {
          mutation.reset()
          setAsking(true)
        }}
      >
        {t("button")}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("confirmTitle", { name })}
        description={t("confirmDescription")}
        confirmLabel={t("issue")}
        destructive={false}
        pending={mutation.isPending}
        error={error}
        onConfirm={() => mutation.mutate()}
      />
      <SlipDialog slip={slip} name={name} onClose={() => setSlip(null)} />
    </>
  )
}

function SlipDialog({
  slip,
  name,
  onClose,
}: {
  slip: PortalSlipDto | null
  name: string
  onClose: () => void
}) {
  const t = useTranslations("students.slip")
  const address =
    typeof window === "undefined" ? "" : `${window.location.host}/login`

  /** A page with only the slip, printed and closed. */
  function print() {
    if (!slip) return
    const page = window.open("", "_blank", "width=480,height=360")
    if (!page) return
    const doc = page.document
    doc.title = t("title")
    const box = doc.createElement("div")
    box.style.cssText =
      "font-family:sans-serif;border:1px dashed #333;padding:16px;max-width:360px"
    const lines: [string, string][] = [
      [t("for"), name],
      [t("address"), address],
      [t("signInWith"), slip.signInWith],
      [t("password"), slip.temporaryPassword],
    ]
    for (const [label, value] of lines) {
      const p = doc.createElement("p")
      const b = doc.createElement("strong")
      b.textContent = `${label}: `
      p.append(b, doc.createTextNode(value))
      box.append(p)
    }
    const hint = doc.createElement("p")
    hint.textContent = t("hint")
    box.append(hint)
    doc.body.append(box)
    page.focus()
    page.print()
    page.close()
  }

  return (
    <Dialog open={slip !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("shownOnce", { name })}</DialogDescription>
        </DialogHeader>
        {slip && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border p-3 text-sm">
            <dt className="text-muted-foreground">{t("address")}</dt>
            <dd>{address}</dd>
            <dt className="text-muted-foreground">{t("signInWith")}</dt>
            <dd>{slip.signInWith}</dd>
            <dt className="text-muted-foreground">{t("password")}</dt>
            <dd className="font-mono text-lg tracking-wider">
              {slip.temporaryPassword}
            </dd>
          </dl>
        )}
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
        <DialogFooter>
          <Button variant="outline" onClick={print}>
            {t("print")}
          </Button>
          <Button onClick={onClose}>{t("done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
