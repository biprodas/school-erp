"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"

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

import { useHeldLink } from "./unsaved-changes"

/** Asks before following a held-back link. Mounted once, in the shell. */
export function UnsavedChangesDialog() {
  const t = useTranslations("forms.unsaved")
  const router = useRouter()
  const { href, stay, forget } = useHeldLink()

  function leave() {
    if (!href) return
    forget()
    router.push(href)
  }

  return (
    <AlertDialog
      open={href !== null}
      onOpenChange={(open) => {
        if (!open) stay()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("leaveTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("leaveDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("stay")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={leave}>
            {t("leave")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
