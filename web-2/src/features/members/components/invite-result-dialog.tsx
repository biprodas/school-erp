"use client"

import { useTranslations } from "next-intl"

import type { InviteResultDto } from "~/api/generated/model"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"

/** Who was invited, as the dialog names them. */
export interface Invited {
  name: string
  email: string | null
  phone: string | null
}

/** What happened: a link sent, a slip password to hand over, or added. */
export function InviteResultDialog({
  result,
  person,
  onClose,
}: {
  result: InviteResultDto | null
  person: Invited
  onClose: () => void
}) {
  const t = useTranslations("staff.invite")
  return (
    <Dialog
      open={result !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("doneTitle")}</DialogTitle>
          <DialogDescription>
            {result?.delivery === "email"
              ? t("sentEmail", { email: person.email ?? "" })
              : result?.delivery === "slip"
                ? t("slipReady", { name: person.name })
                : t("existingAccount", { name: person.name })}
          </DialogDescription>
        </DialogHeader>
        {result?.temporaryPassword && (
          <div className="flex flex-col gap-1 rounded-lg border p-3">
            <span className="text-muted-foreground">
              {t("slipFor", { phone: person.phone ?? "" })}
            </span>
            <span
              className="font-mono text-lg tracking-wider"
              aria-label={t("temporaryPassword")}
            >
              {result.temporaryPassword}
            </span>
            <span className="text-muted-foreground">{t("slipHint")}</span>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>{t("close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
