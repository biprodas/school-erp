"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller } from "react-hook-form"

import type { Designation } from "~/api/generated/model"
import {
  designationCreate,
  designationUpdate,
} from "~/api/generated/tenant-designations"
import { useRoleFindAll } from "~/api/generated/tenant-roles"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"

import { designationSchema, type DesignationForm } from "../schemas"

const formValues = (designation: Designation | null): DesignationForm => ({
  title: designation?.title ?? "",
  description: designation?.description ?? "",
  defaultRoleId: designation?.defaultRoleId ?? "",
  isActive: designation?.isActive ?? true,
})

/** Adds a designation, or edits `designation` when one is given. */
export function DesignationSheet({
  open,
  onOpenChange,
  designation,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  designation: Designation | null
}) {
  const t = useTranslations("staff.designations")
  const queryClient = useQueryClient()
  const editing = designation !== null
  const canReadRoles = allows(usePermissions(), { permission: "roles:read" })
  // Portal roles (guardian, student) can't be a staff member's default.
  const roles = useRoleFindAll({
    query: {
      enabled: open && canReadRoles,
      select: (all) =>
        all.filter(
          (role) => !role.permissions.some((p) => p.startsWith("portal:"))
        ),
    },
  })

  const sheet = useMutationForm({
    schema: designationSchema,
    defaultValues: formValues(designation),
    submit: (values) => {
      const body = {
        title: values.title,
        isActive: values.isActive,
        description: values.description || undefined,
        ...(canReadRoles && { defaultRoleId: values.defaultRoleId || null }),
      }
      return designation
        ? designationUpdate(designation.id, body)
        : designationCreate(body)
    },
    messages: {
      DESIGNATION_TITLE_TAKEN: t("titleTaken"),
      NOT_A_STAFF_ROLE: t("notStaffRole"),
      GRANT_EXCEEDS_OWN: t("roleExceedsOwn"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/designations")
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
    if (open) discard(formValues(designation))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, designation])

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
        id="designation-title"
        label={t("titleLabel")}
        error={sheet.errorOf("title")}
      >
        <Input
          id="designation-title"
          autoComplete="off"
          placeholder={t("titlePlaceholder")}
          {...register("title")}
          {...ariaFor("designation-title", sheet.errorOf("title"))}
        />
      </FormField>
      {canReadRoles && (
        <FormField
          id="designation-role"
          label={t("defaultRole")}
          error={sheet.errorOf("defaultRoleId")}
        >
          <FormSelect
            id="designation-role"
            control={control}
            name="defaultRoleId"
            aria-describedby="designation-role-hint"
          >
            <NativeSelectOption value="">{t("noRole")}</NativeSelectOption>
            {(roles.data ?? []).map((role) => (
              <NativeSelectOption key={role.id} value={role.id}>
                {role.name}
              </NativeSelectOption>
            ))}
          </FormSelect>
          <p
            id="designation-role-hint"
            className="text-sm text-muted-foreground"
          >
            {t("defaultRoleHint")}
          </p>
        </FormField>
      )}
      <FormField id="designation-description" label={t("detailsOptional")}>
        <Textarea
          id="designation-description"
          rows={2}
          {...register("description")}
        />
      </FormField>
      <Controller
        control={control}
        name="isActive"
        render={({ field }) => (
          <label className="flex items-start justify-between gap-4 text-sm">
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("activeLabel")}</span>
              <span className="text-muted-foreground">{t("activeHint")}</span>
            </span>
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
