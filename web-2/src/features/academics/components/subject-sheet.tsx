"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { Subject } from "~/api/generated/model"
import { subjectCreate, subjectUpdate } from "~/api/generated/tenant-subjects"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  optionalNumber,
  SUBJECT_TYPES,
  subjectSchema,
  type SubjectForm,
} from "../schemas"

const formValues = (subject: Subject | null): SubjectForm => ({
  name: subject?.name ?? "",
  code: subject?.code ?? "",
  type: (subject?.type as SubjectForm["type"]) ?? "theory",
  credit: subject?.credit != null ? String(subject.credit) : "",
  description: subject?.description ?? "",
  isActive: subject?.isActive ?? true,
})

/** Adds a subject, or edits `subject` when one is given. */
export function SubjectSheet({
  open,
  onOpenChange,
  subject,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subject: Subject | null
}) {
  const t = useTranslations("academics.subjects")
  const queryClient = useQueryClient()
  const editing = subject !== null

  const sheet = useMutationForm({
    schema: subjectSchema,
    defaultValues: formValues(subject),
    submit: (values) => {
      const body = {
        name: values.name,
        type: values.type,
        isActive: values.isActive,
        credit: optionalNumber(values.credit),
        code: values.code || undefined,
        description: values.description || undefined,
      }
      return subject ? subjectUpdate(subject.id, body) : subjectCreate(body)
    },
    messages: {
      SUBJECT_NAME_TAKEN: t("nameTaken"),
      SUBJECT_CODE_TAKEN: t("codeTaken"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/subjects")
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
    if (open) discard(formValues(subject))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject])

  const { register, control } = sheet.form
  const field = (name: "name" | "code" | "credit") => ({
    ...register(name),
    ...ariaFor(`subject-${name}`, sheet.errorOf(name)),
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
        id="subject-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="subject-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="subject-code"
          label={t("codeOptional")}
          error={sheet.errorOf("code")}
        >
          <Input id="subject-code" autoComplete="off" {...field("code")} />
        </FormField>
        <FormField id="subject-type" label={t("type")}>
          <NativeSelect id="subject-type" {...register("type")}>
            {SUBJECT_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(`types.${type}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <FormField
        id="subject-credit"
        label={t("creditOptional")}
        error={sheet.errorOf("credit")}
      >
        <Input
          id="subject-credit"
          inputMode="numeric"
          autoComplete="off"
          {...field("credit")}
        />
      </FormField>
      <FormField id="subject-description" label={t("detailsOptional")}>
        <Textarea
          id="subject-description"
          rows={2}
          {...register("description")}
        />
      </FormField>
      <Controller
        control={control}
        name="isActive"
        render={({ field: active }) => (
          <label className="flex items-start justify-between gap-4 text-sm">
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("activeLabel")}</span>
              <span className="text-muted-foreground">{t("activeHint")}</span>
            </span>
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
