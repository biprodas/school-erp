"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller, type Control } from "react-hook-form"

import type { Period, Room, Shift } from "~/api/generated/model"
import { periodCreate, periodUpdate } from "~/api/generated/tenant-periods"
import { roomCreate, roomUpdate } from "~/api/generated/tenant-rooms"
import { shiftCreate, shiftUpdate } from "~/api/generated/tenant-shifts"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  hhmm,
  optionalNumber,
  periodSchema,
  ROOM_TYPES,
  roomSchema,
  shiftSchema,
  type PeriodForm,
  type RoomForm,
  type ShiftForm,
} from "../schemas"

type SheetProps<T> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The row to edit; `null` adds one. */
  item: T | null
}

/** Shows a saved toast, refreshes `path` and closes the sheet. */
function useSaved(path: string, onOpenChange: (open: boolean) => void) {
  const t = useTranslations("academics.places")
  const queryClient = useQueryClient()
  return async (editing: boolean) => {
    await invalidateApi(queryClient, path)
    toast.add({
      title: editing ? t("saved") : t("added"),
      type: "success",
      timeout: 4000,
    })
    onOpenChange(false)
  }
}

function ActiveSwitch<F extends { isActive: boolean }>({
  control,
  hint,
}: {
  control: Control<F>
  hint: string
}) {
  const t = useTranslations("academics.places")
  return (
    <Controller
      control={control as unknown as Control<{ isActive: boolean }>}
      name="isActive"
      render={({ field }) => (
        <label className="flex items-start justify-between gap-4 text-sm">
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t("inUse")}</span>
            <span className="text-muted-foreground">{hint}</span>
          </span>
          <Switch
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
          />
        </label>
      )}
    />
  )
}

const shiftValues = (shift: Shift | null): ShiftForm => ({
  name: shift?.name ?? "",
  startTime: hhmm(shift?.startTime),
  endTime: hhmm(shift?.endTime),
  sortOrder: shift ? String(shift.sortOrder) : "",
})

/** Adds or edits a shift (Morning 07:00–12:00). */
export function ShiftSheet({ open, onOpenChange, item }: SheetProps<Shift>) {
  const t = useTranslations("academics.places")
  const saved = useSaved("/api/shifts", onOpenChange)
  const sheet = useMutationForm({
    schema: shiftSchema,
    defaultValues: shiftValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        startTime: values.startTime,
        endTime: values.endTime,
        sortOrder: optionalNumber(values.sortOrder),
      }
      return item ? shiftUpdate(item.id, body) : shiftCreate(body)
    },
    messages: {
      SHIFT_NAME_TAKEN: t("shiftNameTaken"),
      INVALID_TIME_RANGE: t("endBeforeStart"),
    },
    onSuccess: () => saved(item !== null),
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(shiftValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])

  const field = (name: keyof ShiftForm) => ({
    ...sheet.form.register(name),
    ...ariaFor(`shift-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editShift", { name: item.name }) : t("addShift")}
      description={t("shiftDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField
        id="shift-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="shift-name"
          autoComplete="off"
          placeholder={t("shiftPlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="shift-startTime"
          label={t("starts")}
          error={sheet.errorOf("startTime")}
        >
          <Input id="shift-startTime" type="time" {...field("startTime")} />
        </FormField>
        <FormField
          id="shift-endTime"
          label={t("ends")}
          error={sheet.errorOf("endTime")}
        >
          <Input id="shift-endTime" type="time" {...field("endTime")} />
        </FormField>
      </div>
      <FormField
        id="shift-sortOrder"
        label={t("orderOptional")}
        error={sheet.errorOf("sortOrder")}
      >
        <Input
          id="shift-sortOrder"
          inputMode="numeric"
          autoComplete="off"
          {...field("sortOrder")}
        />
      </FormField>
    </FormSheet>
  )
}

const roomValues = (room: Room | null): RoomForm => ({
  name: room?.name ?? "",
  building: room?.building ?? "",
  capacity: room?.capacity != null ? String(room.capacity) : "",
  type: (room?.type as RoomForm["type"]) ?? "classroom",
  isActive: room?.isActive ?? true,
})

/** Adds or edits a room: a home room for sections, a lab, a hall. */
export function RoomSheet({ open, onOpenChange, item }: SheetProps<Room>) {
  const t = useTranslations("academics.places")
  const saved = useSaved("/api/rooms", onOpenChange)
  const sheet = useMutationForm({
    schema: roomSchema,
    defaultValues: roomValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        type: values.type,
        isActive: values.isActive,
        building: values.building || undefined,
        capacity: optionalNumber(values.capacity),
      }
      return item ? roomUpdate(item.id, body) : roomCreate(body)
    },
    messages: { ROOM_NAME_TAKEN: t("roomNameTaken") },
    onSuccess: () => saved(item !== null),
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(roomValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])

  const field = (name: "name" | "building" | "capacity") => ({
    ...sheet.form.register(name),
    ...ariaFor(`room-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editRoom", { name: item.name }) : t("addRoom")}
      description={t("roomDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="room-name"
          label={t("name")}
          error={sheet.errorOf("name")}
        >
          <Input
            id="room-name"
            autoComplete="off"
            placeholder={t("roomPlaceholder")}
            {...field("name")}
          />
        </FormField>
        <FormField id="room-type" label={t("roomType")}>
          <NativeSelect id="room-type" {...sheet.form.register("type")}>
            {ROOM_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(`roomTypes.${type}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="room-building"
          label={t("buildingOptional")}
          error={sheet.errorOf("building")}
        >
          <Input id="room-building" autoComplete="off" {...field("building")} />
        </FormField>
        <FormField
          id="room-capacity"
          label={t("seatsOptional")}
          error={sheet.errorOf("capacity")}
        >
          <Input
            id="room-capacity"
            inputMode="numeric"
            autoComplete="off"
            {...field("capacity")}
          />
        </FormField>
      </div>
      <ActiveSwitch control={sheet.form.control} hint={t("roomActiveHint")} />
    </FormSheet>
  )
}

const periodValues = (period: Period | null): PeriodForm => ({
  name: period?.name ?? "",
  startTime: hhmm(period?.startTime),
  endTime: hhmm(period?.endTime),
  displayOrder: period ? String(period.displayOrder) : "",
  isActive: period?.isActive ?? true,
})

/** Adds or edits a period of the school day (1st period, Tiffin). */
export function PeriodSheet({ open, onOpenChange, item }: SheetProps<Period>) {
  const t = useTranslations("academics.places")
  const saved = useSaved("/api/periods", onOpenChange)
  const sheet = useMutationForm({
    schema: periodSchema,
    defaultValues: periodValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        isActive: values.isActive,
        displayOrder: optionalNumber(values.displayOrder),
        startTime: values.startTime || undefined,
        endTime: values.endTime || undefined,
      }
      return item ? periodUpdate(item.id, body) : periodCreate(body)
    },
    messages: {
      PERIOD_NAME_TAKEN: t("periodNameTaken"),
      INVALID_TIME_RANGE: t("endBeforeStart"),
    },
    onSuccess: () => saved(item !== null),
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(periodValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])

  const field = (name: "name" | "startTime" | "endTime" | "displayOrder") => ({
    ...sheet.form.register(name),
    ...ariaFor(`period-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editPeriod", { name: item.name }) : t("addPeriod")}
      description={t("periodDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField
        id="period-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="period-name"
          autoComplete="off"
          placeholder={t("periodPlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="period-startTime"
          label={t("startsOptional")}
          error={sheet.errorOf("startTime")}
        >
          <Input id="period-startTime" type="time" {...field("startTime")} />
        </FormField>
        <FormField
          id="period-endTime"
          label={t("endsOptional")}
          error={sheet.errorOf("endTime")}
        >
          <Input id="period-endTime" type="time" {...field("endTime")} />
        </FormField>
      </div>
      <FormField
        id="period-displayOrder"
        label={t("orderOptional")}
        error={sheet.errorOf("displayOrder")}
      >
        <Input
          id="period-displayOrder"
          inputMode="numeric"
          autoComplete="off"
          {...field("displayOrder")}
        />
      </FormField>
      <ActiveSwitch control={sheet.form.control} hint={t("periodActiveHint")} />
    </FormSheet>
  )
}
