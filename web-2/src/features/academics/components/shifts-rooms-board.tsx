"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import type { Period, Room, Shift } from "~/api/generated/model"
import { periodRemove, usePeriodFindAll } from "~/api/generated/tenant-periods"
import { roomRemove, useRoomFindAll } from "~/api/generated/tenant-rooms"
import { shiftRemove, useShiftFindAll } from "~/api/generated/tenant-shifts"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { StatusBadge } from "~/components/status-badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { PeriodSheet, RoomSheet, ShiftSheet } from "./place-sheets"

type Kind = "shift" | "room" | "period"
type Item = Shift | Room | Period

/** Each kind's API path, permission resource, delete call and add label. */
const KINDS = {
  shift: {
    path: "/api/shifts",
    resource: "shifts",
    remove: shiftRemove,
    add: "addShift",
  },
  room: {
    path: "/api/rooms",
    resource: "rooms",
    remove: roomRemove,
    add: "addRoom",
  },
  period: {
    path: "/api/periods",
    resource: "periods",
    remove: periodRemove,
    add: "addPeriod",
  },
} as const

/** Refusals a delete can get, and the message key for each. */
const IN_USE: Partial<Record<string, "shiftInUse" | "periodInUse">> = {
  SHIFT_IN_USE: "shiftInUse",
  PERIOD_IN_USE: "periodInUse",
}

/**
 * `/dashboard/academics/shifts-rooms`: the school's shifts, rooms and
 * the periods of its day (PRD 6.4). Sections pick a shift and a home
 * room; the timetable and period attendance use the periods.
 */
export function ShiftsRoomsBoard() {
  const t = useTranslations("academics.places")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (kind: Kind, action: string) =>
    allows(permissions, { permission: `${KINDS[kind].resource}:${action}` })
  const queryClient = useQueryClient()

  const shifts = useShiftFindAll(
    { limit: 100 },
    { query: { enabled: can("shift", "read") } }
  )
  const rooms = useRoomFindAll(
    { limit: 100 },
    { query: { enabled: can("room", "read") } }
  )
  const periods = usePeriodFindAll({
    query: { enabled: can("period", "read") },
  })

  const [editing, setEditing] = useState<{
    kind: Kind
    item: Item | null
  } | null>(null)
  const [deleting, setDeleting] = useState<{ kind: Kind; item: Item } | null>(
    null
  )
  const remove = useMutation({
    mutationFn: ({ kind, item }: { kind: Kind; item: Item }) =>
      KINDS[kind].remove(item.id),
    onSuccess: async (_, { kind }) => {
      await invalidateApi(queryClient, KINDS[kind].path, "/api/sections")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })

  if (!can("shift", "read") && !can("room", "read") && !can("period", "read")) {
    return <NoAccess />
  }

  const menu = (kind: Kind, item: Item) => {
    const update = can(kind, "update")
    const del = can(kind, "delete")
    if (!update && !del) return null
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("actionsFor", { name: item.name })}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {update && (
            <DropdownMenuItem onClick={() => setEditing({ kind, item })}>
              {t("edit")}
            </DropdownMenuItem>
          )}
          {del && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                remove.reset()
                setDeleting({ kind, item })
              }}
            >
              {t("delete")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  const block = (
    kind: Kind,
    title: string,
    hint: string,
    query: { isPending: boolean; error: unknown },
    rows: Item[] | undefined,
    detail: (item: Item) => ReactNode
  ) => {
    if (!can(kind, "read")) return null
    return (
      <section
        aria-labelledby={`${kind}-heading`}
        className="flex flex-col gap-2 rounded-xl border p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 id={`${kind}-heading`} className="font-medium">
              {title}
            </h2>
            <p className="text-sm text-muted-foreground">{hint}</p>
          </div>
          {can(kind, "create") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing({ kind, item: null })}
            >
              <PlusIcon data-icon="inline-start" />
              {t(KINDS[kind].add)}
            </Button>
          )}
        </div>
        {query.isPending ? (
          <div
            role="status"
            aria-label={t("loading")}
            className="flex flex-col gap-2"
          >
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : query.error ? (
          <p role="alert" className="text-sm text-destructive">
            {ta(apiErrorMessage(query.error))}
          </p>
        ) : rows?.length ? (
          <ul className="divide-y" aria-label={title}>
            {rows.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {detail(item)}
                  </span>
                  {"isActive" in item && !item.isActive && (
                    <StatusBadge status="inactive" />
                  )}
                </span>
                {menu(kind, item)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t(`no.${kind}`)}</p>
        )}
      </section>
    )
  }

  const span = (start: string | null, end: string | null) =>
    start && end
      ? t("timeSpan", { start: f.time(start), end: f.time(end) })
      : ""

  const inUse =
    isApiError(remove.error) && remove.error.code
      ? IN_USE[remove.error.code]
      : undefined
  const deletingError = remove.error
    ? inUse
      ? t(inUse)
      : ta(apiErrorMessage(remove.error))
    : null

  return (
    <div className="flex flex-col gap-6">
      {block(
        "shift",
        t("shifts"),
        t("shiftsHint"),
        shifts,
        shifts.data?.items,
        (item) => {
          const shift = item as Shift
          return span(shift.startTime, shift.endTime)
        }
      )}
      {block(
        "room",
        t("rooms"),
        t("roomsHint"),
        rooms,
        rooms.data?.items,
        (item) => {
          const room = item as Room
          return [
            t(`roomTypes.${room.type}`),
            room.building,
            room.capacity != null
              ? t("seats", {
                  count: room.capacity,
                  seats: f.number(room.capacity),
                })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")
        }
      )}
      {block(
        "period",
        t("periods"),
        t("periodsHint"),
        periods,
        periods.data,
        (item) => {
          const period = item as Period
          return span(period.startTime, period.endTime)
        }
      )}

      <ShiftSheet
        open={editing?.kind === "shift"}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.kind === "shift" ? (editing.item as Shift | null) : null}
      />
      <RoomSheet
        open={editing?.kind === "room"}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.kind === "room" ? (editing.item as Room | null) : null}
      />
      <PeriodSheet
        open={editing?.kind === "period"}
        onOpenChange={(open) => !open && setEditing(null)}
        item={
          editing?.kind === "period" ? (editing.item as Period | null) : null
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={t("deleteTitle", { name: deleting?.item.name ?? "" })}
        description={deleting ? t(`deleteDescription.${deleting.kind}`) : ""}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={deletingError}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </div>
  )
}
