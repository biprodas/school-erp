"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { Class } from "~/api/generated/model"
import { classCreate, classUpdate } from "~/api/generated/tenant-classes"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { classSchema, optionalNumber, type ClassForm } from "../schemas"

const formValues = (schoolClass: Class | null): ClassForm => ({
  name: schoolClass?.name ?? "",
  code: schoolClass?.code ?? "",
  level: schoolClass?.level != null ? String(schoolClass.level) : "",
  description: schoolClass?.description ?? "",
  isActive: schoolClass?.isActive ?? true,
})

/** Adds a class, or edits `schoolClass` when one is given. */
export function ClassSheet({
  open,
  onOpenChange,
  schoolClass,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolClass: Class | null
}) {
  const t = useTranslations("academics.classes")
  const queryClient = useQueryClient()
  const editing = schoolClass !== null

  const sheet = useMutationForm({
    schema: classSchema,
    defaultValues: formValues(schoolClass),
    submit: (values) => {
      const body = {
        name: values.name,
        level: optionalNumber(values.level),
        isActive: values.isActive,
        code: values.code || undefined,
        description: values.description || undefined,
      }
      return schoolClass ? classUpdate(schoolClass.id, body) : classCreate(body)
    },
    messages: { CLASS_NAME_TAKEN: t("nameTaken") },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/classes", "/api/sections")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(schoolClass))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, schoolClass])

  const { register, control } = sheet.form
  const field = (name: "name" | "code" | "level") => ({
    ...register(name),
    ...ariaFor(`class-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t("editTitle") : t("addTitle")}
      description={t("formDescription")}
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      <FormField
        id="class-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="class-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="class-level"
          label={t("levelOptional")}
          error={sheet.errorOf("level")}
        >
          <Input
            id="class-level"
            inputMode="numeric"
            autoComplete="off"
            {...field("level")}
          />
        </FormField>
        <FormField
          id="class-code"
          label={t("codeOptional")}
          error={sheet.errorOf("code")}
        >
          <Input id="class-code" autoComplete="off" {...field("code")} />
        </FormField>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">{t("levelHint")}</p>
      <FormField
        id="class-description"
        label={t("detailsOptional")}
        error={sheet.errorOf("description")}
      >
        <Textarea
          id="class-description"
          rows={2}
          {...register("description")}
        />
      </FormField>
      <Controller
        control={control}
        name="isActive"
        render={({ field: active }) => (
          <label className="flex items-center justify-between gap-4 text-sm font-medium">
            {t("activeLabel")}
            <Switch
              checked={active.value}
              onCheckedChange={active.onChange}
              onBlur={active.onBlur}
            />
          </label>
        )}
      />
    </FormSheet>
  )
}
