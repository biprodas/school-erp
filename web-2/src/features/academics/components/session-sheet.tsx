"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller, type Control } from "react-hook-form"

import type { AcademicYear } from "~/api/generated/model"
import {
  academicYearCreate,
  academicYearUpdate,
} from "~/api/generated/tenant-academic-years"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { sessionSchema, type SessionForm } from "../schemas"

const formValues = (session: AcademicYear | null): SessionForm =>
  session
    ? {
        name: session.name,
        code: session.code ?? "",
        startDate: session.startDate ?? "",
        endDate: session.endDate ?? "",
        description: session.description ?? "",
        isActive: session.isActive,
        isCurrent: session.isCurrent,
      }
    : {
        name: "",
        code: "",
        startDate: "",
        endDate: "",
        description: "",
        isActive: true,
        isCurrent: false,
      }

/** Adds a session, or edits `session` when one is given. */
export function SessionSheet({
  open,
  onOpenChange,
  session,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  session: AcademicYear | null
}) {
  const t = useTranslations("academics.sessions")
  const queryClient = useQueryClient()
  const editing = session !== null

  const sheet = useMutationForm({
    schema: sessionSchema,
    defaultValues: formValues(session),
    submit: ({ isCurrent, ...values }) =>
      session
        ? // "Current" changes through its own action, with a confirmation.
          academicYearUpdate(session.id, values)
        : academicYearCreate({
            ...values,
            isCurrent,
            code: values.code || undefined,
            description: values.description || undefined,
          }),
    messages: {
      ACADEMIC_YEAR_NAME_TAKEN: t("nameTaken"),
      SESSION_OVERLAP: t("overlap"),
      INVALID_DATE_RANGE: t("endBeforeStart"),
      SESSION_TERMS_OUTSIDE: t("termsOutside"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/academic-years")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  // Start from the chosen session each time the sheet opens.
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(session))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session])

  const { register, control } = sheet.form
  const field = (name: "name" | "code" | "startDate" | "endDate") => ({
    ...register(name),
    ...ariaFor(`session-${name}`, sheet.errorOf(name)),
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
        id="session-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="session-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="session-startDate"
          label={t("startDate")}
          error={sheet.errorOf("startDate")}
        >
          <Input id="session-startDate" type="date" {...field("startDate")} />
        </FormField>
        <FormField
          id="session-endDate"
          label={t("endDate")}
          error={sheet.errorOf("endDate")}
        >
          <Input id="session-endDate" type="date" {...field("endDate")} />
        </FormField>
      </div>
      <FormField
        id="session-code"
        label={t("codeOptional")}
        error={sheet.errorOf("code")}
      >
        <Input id="session-code" autoComplete="off" {...field("code")} />
      </FormField>
      <FormField
        id="session-description"
        label={t("detailsOptional")}
        error={sheet.errorOf("description")}
      >
        <Textarea
          id="session-description"
          rows={2}
          {...register("description")}
        />
      </FormField>
      <SwitchRow control={control} name="isActive" label={t("activeLabel")} />
      {!editing && (
        <SwitchRow
          control={control}
          name="isCurrent"
          label={t("makeCurrent")}
          hint={t("makeCurrentHint")}
        />
      )}
    </FormSheet>
  )
}

function SwitchRow({
  control,
  name,
  label,
  hint,
}: {
  control: Control<SessionForm>
  name: "isActive" | "isCurrent"
  label: string
  hint?: string
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex items-start justify-between gap-4 text-sm">
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{label}</span>
            {hint && <span className="text-muted-foreground">{hint}</span>}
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
