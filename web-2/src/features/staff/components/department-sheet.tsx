"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { Department } from "~/api/generated/model"
import {
  departmentCreate,
  departmentUpdate,
} from "~/api/generated/tenant-departments"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { departmentSchema, type DepartmentForm } from "../schemas"

const EMPTY: DepartmentForm = {
  name: "",
  code: "",
  description: "",
  isActive: true,
}

const formValues = (department: Department | null): DepartmentForm =>
  department
    ? {
        name: department.name,
        code: department.code ?? "",
        description: department.description ?? "",
        isActive: department.isActive,
      }
    : EMPTY

/** Adds a department, or edits `department` when one is given. */
export function DepartmentSheet({
  open,
  onOpenChange,
  department,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  department: Department | null
}) {
  const t = useTranslations("staff.departments")
  const queryClient = useQueryClient()
  const editing = department !== null

  const sheet = useMutationForm({
    schema: departmentSchema,
    defaultValues: formValues(department),
    submit: (values) =>
      department
        ? departmentUpdate(department.id, values)
        : departmentCreate({
            ...values,
            code: values.code || undefined,
            description: values.description || undefined,
          }),
    messages: { DEPARTMENT_NAME_TAKEN: t("nameTaken") },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/departments")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  // Start from the chosen department each time the sheet opens.
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(department))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, department])

  const { register, control } = sheet.form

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
        id="department-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="department-name"
          autoComplete="off"
          {...register("name")}
          {...ariaFor("department-name", sheet.errorOf("name"))}
        />
      </FormField>
      <FormField
        id="department-code"
        label={t("codeOptional")}
        error={sheet.errorOf("code")}
      >
        <Input
          id="department-code"
          autoComplete="off"
          {...register("code")}
          {...ariaFor("department-code", sheet.errorOf("code"))}
        />
      </FormField>
      <FormField
        id="department-description"
        label={t("detailsOptional")}
        error={sheet.errorOf("description")}
      >
        <Textarea
          id="department-description"
          rows={3}
          {...register("description")}
          {...ariaFor("department-description", sheet.errorOf("description"))}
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
