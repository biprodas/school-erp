"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { Section } from "~/api/generated/model"
import { useRoomFindAll } from "~/api/generated/tenant-rooms"
import { sectionUpdate } from "~/api/generated/tenant-sections"
import { useShiftFindAll } from "~/api/generated/tenant-shifts"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { optionalNumber, sectionSchema, type SectionForm } from "../schemas"

const formValues = (section: Section | null): SectionForm => ({
  name: section?.name ?? "",
  shiftId: section?.shiftId ?? "",
  roomId: section?.roomId ?? "",
  capacity: section?.capacity != null ? String(section.capacity) : "",
  isActive: section?.isActive ?? true,
})

/** Edits a section: its name, shift, room and capacity. */
export function SectionSheet({
  open,
  onOpenChange,
  section,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  section: Section | null
}) {
  const t = useTranslations("academics.sections")
  const queryClient = useQueryClient()
  const shifts = useShiftFindAll({ limit: 100 }, { query: { enabled: open } })
  const rooms = useRoomFindAll({ limit: 100 }, { query: { enabled: open } })

  const sheet = useMutationForm({
    schema: sectionSchema,
    defaultValues: formValues(section),
    submit: (values) =>
      sectionUpdate(section!.id, {
        name: values.name,
        isActive: values.isActive,
        // Empty clears them.
        shiftId: values.shiftId || null,
        roomId: values.roomId || null,
        capacity: optionalNumber(values.capacity) ?? null,
      }),
    messages: { SECTION_NAME_TAKEN: t("nameTaken") },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/sections")
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(section))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, section])

  const { register, control } = sheet.form
  const className = section?.schoolClass?.name ?? ""

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editTitle", { className, section: section?.name ?? "" })}
      description={t("formDescription")}
      form={sheet}
      submitLabel={t("saveChanges")}
    >
      <FormField
        id="section-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="section-name"
          autoComplete="off"
          {...register("name")}
          {...ariaFor("section-name", sheet.errorOf("name"))}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="section-shift" label={t("shiftOptional")}>
          <FormSelect id="section-shift" control={control} name="shiftId">
            <NativeSelectOption value="">{t("noneOption")}</NativeSelectOption>
            {(shifts.data?.items ?? []).map((shift) => (
              <NativeSelectOption key={shift.id} value={shift.id}>
                {shift.name}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
        <FormField id="section-room" label={t("roomOptional")}>
          <FormSelect id="section-room" control={control} name="roomId">
            <NativeSelectOption value="">{t("noneOption")}</NativeSelectOption>
            {(rooms.data?.items ?? [])
              // Rooms switched off aren't offered, but a section keeps its own.
              .filter((room) => room.isActive || room.id === section?.roomId)
              .map((room) => (
                <NativeSelectOption key={room.id} value={room.id}>
                  {room.name}
                </NativeSelectOption>
              ))}
          </FormSelect>
        </FormField>
      </div>
      <FormField
        id="section-capacity"
        label={t("capacityOptional")}
        error={sheet.errorOf("capacity")}
      >
        <Input
          id="section-capacity"
          inputMode="numeric"
          autoComplete="off"
          {...register("capacity")}
          {...ariaFor("section-capacity", sheet.errorOf("capacity"))}
        />
      </FormField>
      <Controller
        control={control}
        name="isActive"
        render={({ field }) => (
          <label className="flex items-center justify-between gap-4 text-sm font-medium">
            {t("activeLabel")}
            <Switch
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
            />
          </label>
        )}
      />
    </FormSheet>
  )
}
