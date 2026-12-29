"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"

import type { MarkEntryDto, MarkGridViewDto } from "~/api/generated/model"
import {
  getMarkSheetGridQueryKey,
  markSheetSave,
} from "~/api/generated/tenant-exams"
import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { newIdempotencyKey } from "~/lib/idempotency-key"

import {
  cellKey,
  cellText,
  parseCell,
  pendingEntries,
  settleDrafts,
  type Drafts,
} from "./mark-cells"

/** Saves once typing pauses this long. */
const SAVE_AFTER = 700
/** Tries again this long after a failed save (offline, server down). */
const RETRY_AFTER = 5_000

export type SaveState = "saved" | "saving" | "invalid" | "failed" | "refused"

/** The server refused the marks themselves: sending them again won't help. */
const isRefusal = (error: unknown) =>
  isApiError(error) && [400, 403, 404, 409].includes(error.status)

/**
 * Autosave for a mark sheet. Typed cells are kept as drafts over the
 * server's grid, so neither a save's answer nor a refetch replaces what
 * is being typed. One save runs at a time, with every valid draft; the
 * answer brings the new grades. Failed saves are tried again by
 * themselves; refused ones (the sheet was submitted meanwhile) wait for
 * `reload`, which drops the drafts.
 */
export function useMarkEntry(grid: MarkGridViewDto) {
  const queryClient = useQueryClient()
  const sheetId = grid.sheet.id
  const queryKey = getMarkSheetGridQueryKey(sheetId)
  const [drafts, setDrafts] = useState<Drafts>({})

  const save = useMutation({
    // Offline fails at once, and is shown, instead of waiting silently.
    networkMode: "always",
    mutationFn: ({
      entries,
    }: {
      entries: MarkEntryDto[]
      sent: Record<string, string>
    }) =>
      markSheetSave(
        sheetId,
        { entries },
        { headers: { "Idempotency-Key": newIdempotencyKey() } }
      ),
    onSuccess: async (saved, { sent }) => {
      // A refetch already under way may carry the marks from before.
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData(queryKey, saved)
      const byId = new Map(saved.students.map((s) => [s.enrollmentId, s]))
      setDrafts((now) =>
        settleDrafts(now, sent, (key) => {
          const [enrollmentId, componentId] = key.split(":")
          return cellText(byId.get(enrollmentId)?.marks[componentId])
        })
      )
      // The exam's setup is fixed once marks exist (`hasMarks`).
      void invalidateApi(queryClient, `/api/exams/${saved.sheet.examId}`)
    },
  })

  const pending = pendingEntries(drafts, grid.subject.components)
  const waiting = pending.entries.length > 0
  const refused = save.isError && isRefusal(save.error)
  const failed = save.isError && !refused && waiting
  useUnsavedChanges(waiting || pending.invalid > 0)

  const { mutate, isPending } = save
  useEffect(() => {
    if (!waiting || isPending || refused) return
    const send = () => mutate(pendingEntries(drafts, grid.subject.components))
    const timer = setTimeout(send, failed ? RETRY_AFTER : SAVE_AFTER)
    if (failed) window.addEventListener("online", send)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("online", send)
    }
  }, [
    drafts,
    waiting,
    isPending,
    refused,
    failed,
    mutate,
    grid.subject.components,
  ])

  // Both keep their identity while typing: the grid's rows are memoized on
  // them, and a new one would redraw the whole class on every key.
  const { components } = grid.subject
  /** Puts text in cells, as if typed. */
  const type = useCallback(
    (cells: { enrollmentId: string; componentId: string; text: string }[]) => {
      if (cells.length === 0) return
      setDrafts((now) => ({
        ...now,
        ...Object.fromEntries(
          cells.map((c) => [
            cellKey(c.enrollmentId, c.componentId),
            { text: c.text, saved: false },
          ])
        ),
      }))
    },
    []
  )
  /** The cell was left: its text becomes what will be shown once saved. */
  const leave = useCallback(
    (enrollmentId: string, componentId: string) => {
      const key = cellKey(enrollmentId, componentId)
      const component = components.find((c) => c.id === componentId)
      setDrafts((now) => {
        const draft = now[key]
        if (!draft || !component) return now
        if (draft.saved) {
          const next = { ...now }
          delete next[key]
          return next
        }
        const parsed = parseCell(draft.text, component.fullMarks)
        const text = parsed.ok ? cellText(parsed.cell) : draft.text
        return text === draft.text
          ? now
          : { ...now, [key]: { text, saved: false } }
      })
    },
    [components]
  )

  const state: SaveState = refused
    ? "refused"
    : failed
      ? "failed"
      : isPending || waiting
        ? "saving"
        : pending.invalid > 0
          ? "invalid"
          : "saved"

  return {
    drafts,
    state,
    invalid: pending.invalid,
    error: save.error,
    type,
    leave,
    retry() {
      if (waiting && !isPending) {
        mutate(pendingEntries(drafts, grid.subject.components))
      }
    },
    /** Drops what wasn't saved and shows the sheet as it is now. */
    async reload() {
      setDrafts({})
      save.reset()
      await queryClient.invalidateQueries({ queryKey })
    },
  }
}
