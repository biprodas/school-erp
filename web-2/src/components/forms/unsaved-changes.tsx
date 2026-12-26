"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useEffect, useId } from "react"
import { create } from "zustand"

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

interface UnsavedChangesState {
  /** Forms on the page with changes not yet saved. */
  dirty: ReadonlySet<string>
  /** Where a held-back link was going, while the dialog asks. */
  pendingHref: string | null
  setDirty: (id: string, dirty: boolean) => void
  hold: (href: string) => void
  release: () => void
}

const useUnsavedStore = create<UnsavedChangesState>((set) => ({
  dirty: new Set(),
  pendingHref: null,
  setDirty: (id, dirty) =>
    set((state) => {
      if (state.dirty.has(id) === dirty) return state
      const next = new Set(state.dirty)
      if (dirty) next.add(id)
      else next.delete(id)
      return { dirty: next }
    }),
  hold: (href) => set({ pendingHref: href }),
  release: () => set({ pendingHref: null }),
}))

/**
 * Marks this form's changes as unsaved while `dirty` is true: the
 * browser asks before a reload or closing the tab, and the shell's links
 * ask before leaving the page (`useLeaveGuard`).
 */
export function useUnsavedChanges(dirty: boolean) {
  const id = useId()
  const setDirty = useUnsavedStore((state) => state.setDirty)

  useEffect(() => {
    setDirty(id, dirty)
    return () => setDirty(id, false)
  }, [id, dirty, setDirty])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])
}

/**
 * For a `<Link onNavigate>`: holds the navigation back while a form has
 * unsaved changes, and lets `UnsavedChangesDialog` ask first.
 */
export function useLeaveGuard() {
  const hold = useUnsavedStore((state) => state.hold)
  return (event: { preventDefault: () => void }, href: string) => {
    if (useUnsavedStore.getState().dirty.size === 0) return
    event.preventDefault()
    hold(href)
  }
}

/** Asks before following a held-back link. Mounted once, in the shell. */
export function UnsavedChangesDialog() {
  const t = useTranslations("forms.unsaved")
  const router = useRouter()
  const pendingHref = useUnsavedStore((state) => state.pendingHref)
  const release = useUnsavedStore((state) => state.release)

  function leave() {
    if (!pendingHref) return
    // The forms unmount with the page; until then nothing should ask again.
    useUnsavedStore.setState({ dirty: new Set(), pendingHref: null })
    router.push(pendingHref)
  }

  return (
    <AlertDialog
      open={pendingHref !== null}
      onOpenChange={(open) => {
        if (!open) release()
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

/** For tests: forget every form's state. */
export const resetUnsavedChanges = () =>
  useUnsavedStore.setState({ dirty: new Set(), pendingHref: null })
