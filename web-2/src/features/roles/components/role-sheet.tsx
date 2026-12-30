"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type { Role } from "~/api/generated/model"
import { roleClone, roleCreate, roleUpdate } from "~/api/generated/tenant-roles"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { useRoleLabel } from "~/features/shell/role-label"
import { invalidateApi } from "~/lib/api/invalidate"

import { roleSchema, SCOPES, type RoleForm } from "../schemas"

export type RoleSheetMode = "create" | "copy" | "edit"

/**
 * A role's name, description and reach: for a new one, a copy of `role`
 * (which keeps its permissions and reach), or `role` itself. Built-in
 * roles keep their name and reach.
 */
export function RoleSheet({
  mode,
  role,
  open,
  onOpenChange,
  onSaved,
}: {
  mode: RoleSheetMode
  role: Role | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (role: Role) => void
}) {
  const t = useTranslations("roles")
  const label = useRoleLabel()
  const queryClient = useQueryClient()
  const start: RoleForm = {
    name: mode === "edit" ? (role?.name ?? "") : "",
    // The built-in descriptions are in English whatever the school speaks.
    description:
      mode === "create" || role?.isSystem ? "" : (role?.description ?? ""),
    scope: role?.scope ?? "school",
  }

  const sheet = useMutationForm({
    schema: roleSchema,
    defaultValues: start,
    messages: {
      ROLE_NAME_TAKEN: t("errors.nameTaken"),
      GRANT_EXCEEDS_OWN: t("errors.exceedsOwn"),
      MODULE_NOT_IN_PLAN: t("notInPlan"),
    },
    submit: ({ name, description, scope }) => {
      if (mode === "copy") {
        return roleClone(role!.id, { name, description })
      }
      if (mode === "create") return roleCreate({ name, description, scope })
      return roleUpdate(role!.id, { name, description, scope })
    },
    onSuccess: async (saved) => {
      await invalidateApi(queryClient, "/api/roles", "/api/users")
      onOpenChange(false)
      onSaved(saved)
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(start)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, role, mode])

  const { register, control } = sheet.form
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        mode === "create"
          ? t("sheet.create")
          : t(`sheet.${mode}`, { name: label(role?.name ?? "") })
      }
      description={t(`sheet.${mode}Hint`)}
      form={sheet}
      submitLabel={mode === "edit" ? t("sheet.save") : t("sheet.add")}
    >
      <FormField
        id="role-name"
        label={t("sheet.name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="role-name"
          autoComplete="off"
          {...register("name")}
          {...ariaFor("role-name", sheet.errorOf("name"))}
        />
      </FormField>
      <FormField
        id="role-description"
        label={t("sheet.description")}
        error={sheet.errorOf("description")}
      >
        <Textarea
          id="role-description"
          rows={3}
          {...register("description")}
          {...ariaFor("role-description", sheet.errorOf("description"))}
        />
      </FormField>
      {mode === "copy" ? (
        <p className="text-sm text-muted-foreground">
          {t(`scopes.${start.scope}`)}
        </p>
      ) : (
        <FormField id="role-scope" label={t("scope")}>
          <FormSelect id="role-scope" control={control} name="scope">
            {SCOPES.map((scope) => (
              <NativeSelectOption key={scope} value={scope}>
                {t(`scopes.${scope}`)}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
      )}
    </FormSheet>
  )
}
