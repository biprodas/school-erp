"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ChevronDownIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useRef, useState, type KeyboardEvent } from "react"

import {
  CountsAs,
  type RosterEntryDto,
  type RosterViewDto,
} from "~/api/generated/model"
import {
  attendanceSubmit,
  getAttendanceRosterQueryKey,
  useAttendanceRoster,
} from "~/api/generated/tenant-attendance"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Kbd } from "~/components/ui/kbd"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { newIdempotencyKey } from "~/lib/idempotency-key"
import { cn } from "~/lib/utils"

import {
  COUNTS_AS_ORDER,
  COUNTS_AS_TONE,
  useAttendanceStatuses,
} from "../statuses"
import { Corrections } from "./corrections"

const ERRORS = [
  "ATTENDANCE_HOLIDAY",
  "ATTENDANCE_FUTURE_DATE",
  "ATTENDANCE_LOCKED",
  "DATE_OUTSIDE_SESSION",
  "NOT_IN_ROSTER",
  "PERIOD_REQUIRED",
] as const

/**
 * One section's register for a day. Everyone starts Present (Leave when
 * on approved leave) until it is saved; a tap, or a key, sets a student's
 * status. Only the changes are sent. Changing a status that was already
 * saved, or an approved leave, is a correction: it asks for a reason and
 * shows up under the register.
 */
export function Register({
  sectionId,
  date,
  periodId,
  onBack,
}: {
  sectionId: string
  date: string
  periodId: string | null
  onBack: () => void
}) {
  const t = useTranslations("attendance.register")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const bn = useLocale() === "bn"
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const statuses = useAttendanceStatuses()
  const params = { date, ...(periodId && { periodId }) }
  const roster = useAttendanceRoster(sectionId, params)
  const listRef = useRef<HTMLDivElement>(null)

  const [changes, setChanges] = useState<Record<string, string>>({})
  const [asking, setAsking] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)
  useUnsavedChanges(Object.keys(changes).length > 0)

  const save = useMutation({
    mutationFn: (reason: string | undefined) =>
      attendanceSubmit(
        sectionId,
        {
          records: Object.entries(changes).map(([enrollmentId, status]) => ({
            enrollmentId,
            status,
          })),
          ...(reason && { reason }),
        },
        params,
        { headers: { "Idempotency-Key": idempotencyKey } }
      ),
    onSuccess: (view) => {
      queryClient.setQueryData(
        getAttendanceRosterQueryKey(sectionId, params),
        view
      )
      setChanges({})
      setAsking(false)
      setIdempotencyKey(newIdempotencyKey())
      void invalidateApi(
        queryClient,
        "/api/attendance/submission-status",
        `/api/attendance/sections/${sectionId}/corrections`
      )
      toast.add({
        title: t("saved", { count: view.summary.total }),
        type: "success",
        timeout: 4000,
      })
    },
    onError: (error) => {
      if (isApiError(error) && error.code === "CORRECTION_REASON_REQUIRED") {
        setAsking(true)
      }
    },
  })

  if (roster.isPending || statuses.query.isPending) {
    return <Skeleton className="h-96" />
  }
  if (roster.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p className="text-destructive">{errorText(roster.error)}</p>
        <Button variant="outline" size="sm" onClick={onBack}>
          {t("back")}
        </Button>
      </div>
    )
  }

  const view: RosterViewDto = roster.data
  const mayTake = can(permissions, "attendance:take")
  const mayUnlock = can(permissions, "attendance:edit_locked")
  const editable = mayTake && !view.dayOff && (!view.locked || mayUnlock)
  const statusOf = (s: RosterEntryDto) => changes[s.enrollmentId] ?? s.status
  const corrections = view.students.filter(
    (s) => s.enrollmentId in changes && (s.recorded || s.onLeave)
  )

  function errorText(error: unknown) {
    if (isApiError(error)) {
      const code = ERRORS.find((c) => c === error.code)
      if (code) return t(`errors.${code}`)
    }
    return ta(apiErrorMessage(error))
  }

  function setStatus(student: RosterEntryDto, code: string) {
    setChanges((current) => {
      const next = { ...current }
      if (code === student.status) delete next[student.enrollmentId]
      else next[student.enrollmentId] = code
      return next
    })
  }

  function markAll(code: string) {
    setChanges(() => {
      const next: Record<string, string> = {}
      for (const s of view.students) {
        // Approved leave stays unless changed one by one.
        const wanted = s.onLeave ? s.status : code
        if (wanted !== s.status) next[s.enrollmentId] = wanted
      }
      return next
    })
  }

  function submit() {
    if (corrections.length > 0) setAsking(true)
    else save.mutate(undefined)
  }

  /** Arrows move between students; a status key sets one and moves on. */
  function onRowKey(event: KeyboardEvent, index: number) {
    const rows =
      listRef.current?.querySelectorAll<HTMLElement>("[role=radiogroup]")
    const focusRow = (i: number) =>
      rows?.[i]?.querySelector<HTMLElement>("[aria-checked=true]")?.focus()
    const student = view.students[index]
    if (event.key === "ArrowDown") {
      event.preventDefault()
      focusRow(index + 1)
      return
    }
    if (event.key === "ArrowUp") {
      event.preventDefault()
      focusRow(index - 1)
      return
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault()
      const codes = statuses.active.map((s) => s.code)
      const at = codes.indexOf(statusOf(student))
      const step = event.key === "ArrowRight" ? 1 : -1
      const code = codes[(at + step + codes.length) % codes.length]
      setStatus(student, code)
      rows?.[index]
        ?.querySelector<HTMLElement>(`[data-code="${code}"]`)
        ?.focus()
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const code = statuses.keys.get(event.key.toLowerCase())
    if (code) {
      event.preventDefault()
      setStatus(student, code)
      if (rows?.[index + 1]) focusRow(index + 1)
      else
        rows?.[index]
          ?.querySelector<HTMLElement>(`[data-code="${code}"]`)
          ?.focus()
    }
  }

  // Counts as the register now stands, unsaved changes included.
  const counts = Object.fromEntries(
    COUNTS_AS_ORDER.map((c) => [c, 0])
  ) as Record<CountsAs, number>
  for (const s of view.students) {
    const countsAs = statuses.byCode.get(statusOf(s))?.countsAs
    if (countsAs) counts[countsAs]++
  }
  const dirty = Object.keys(changes).length > 0
  const title = t("title", {
    className: view.section.className,
    section: view.section.name,
  })

  return (
    <section aria-labelledby="register-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="register-title" className="text-lg font-medium">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {f.date(view.date)}
            {" · "}
            {view.register
              ? t("takenAt", { time: f.dateTime(view.register.updatedAt) })
              : t("notTaken")}
          </p>
        </div>
        {editable && view.students.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="sm" />}
            >
              {t("markAll")}
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {statuses.active.map((s) => (
                <DropdownMenuItem key={s.code} onClick={() => markAll(s.code)}>
                  {statuses.label(s.code)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {view.dayOff ? (
        <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
          {view.dayOff.reason === "weekend"
            ? t("weekend")
            : t("holiday", { name: view.dayOff.name })}
        </p>
      ) : view.locked ? (
        <p role="status" className="rounded-lg border bg-muted/50 p-3 text-sm">
          {mayUnlock ? t("lockedCanEdit") : t("locked")}
        </p>
      ) : !view.register && editable ? (
        <p className="text-sm text-muted-foreground">{t("defaultHint")}</p>
      ) : null}

      {view.students.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noStudents")}</p>
      ) : (
        <div
          ref={listRef}
          className="flex flex-col divide-y rounded-lg border bg-card"
        >
          {view.students.map((student, index) => {
            const status = statusOf(student)
            const name = (bn && student.nameBn) || student.name
            return (
              <div
                key={student.enrollmentId}
                className={cn(
                  "flex flex-col gap-2 p-3 sm:flex-row sm:items-center",
                  student.enrollmentId in changes && "bg-muted/40"
                )}
              >
                <div className="flex min-w-0 flex-1 items-baseline gap-3">
                  <span className="w-8 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
                    {student.rollNo ?? "–"}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{name}</span>
                    {(student.onLeave || !student.active) && (
                      <span className="flex gap-1">
                        {student.onLeave && (
                          <Badge variant="secondary">{t("onLeave")}</Badge>
                        )}
                        {!student.active && (
                          <Badge variant="outline">{t("leftSection")}</Badge>
                        )}
                      </span>
                    )}
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label={t("statusOf", { name })}
                  aria-readonly={!editable || undefined}
                  className="flex flex-wrap gap-1.5 pl-11 sm:pl-0"
                  onKeyDown={editable ? (e) => onRowKey(e, index) : undefined}
                >
                  {statuses.active.map((s) => {
                    const checked = s.code === status
                    return (
                      <button
                        key={s.code}
                        type="button"
                        role="radio"
                        data-code={s.code}
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        disabled={!editable && !checked}
                        onClick={() => editable && setStatus(student, s.code)}
                        className={cn(
                          "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-1 disabled:opacity-40",
                          "border-input bg-background hover:bg-muted",
                          COUNTS_AS_TONE[s.countsAs]
                        )}
                      >
                        <span aria-hidden className="sm:hidden">
                          {s.symbol}
                        </span>
                        <span className="max-sm:sr-only">
                          {statuses.label(s.code)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editable && statuses.keys.size > 0 && (
        <p className="hidden text-xs text-muted-foreground sm:block">
          {t("keysHint")}{" "}
          {[...statuses.keys].map(([key, code]) => (
            <span key={key} className="mr-2 whitespace-nowrap">
              <Kbd>{key.toUpperCase()}</Kbd> {statuses.label(code)}
            </span>
          ))}
        </p>
      )}

      {view.register && (
        <Corrections
          sectionId={sectionId}
          date={date}
          periodId={periodId}
          label={statuses.label}
        />
      )}

      {editable && view.students.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-x-4 gap-y-2 border-t bg-background/95 px-1 py-3 backdrop-blur">
          <p
            className="flex flex-1 flex-wrap gap-x-3 text-sm"
            role="status"
            aria-label={t("countsLabel")}
          >
            {COUNTS_AS_ORDER.filter(
              (c) => c === CountsAs.present || counts[c] > 0
            ).map((c) => (
              <span key={c} className="whitespace-nowrap">
                {t(`counts.${c}`)}{" "}
                <span className="font-medium tabular-nums">
                  {f.number(counts[c])}
                </span>
              </span>
            ))}
          </p>
          {save.isError && !asking && (
            <p role="alert" className="w-full text-sm text-destructive">
              {errorText(save.error)}
            </p>
          )}
          <Button
            onClick={submit}
            disabled={save.isPending || (!!view.register && !dirty)}
          >
            {view.register ? t("saveChanges") : t("save")}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("reasonTitle")}
        description={t("reasonDescription", { count: corrections.length })}
        confirmLabel={t("saveChanges")}
        destructive={false}
        reason={{ label: t("reason") }}
        pending={save.isPending}
        error={save.isError && asking ? errorText(save.error) : null}
        onConfirm={(reason) => save.mutate(reason)}
      />
    </section>
  )
}
