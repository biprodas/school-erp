"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type { CreatedUserDto, User } from "~/api/generated/model"
import {
  platformUserCreate,
  platformUserUpdate,
} from "~/api/generated/platform-users"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { STAFF_ROLES, type StaffRole } from "../../access/permissions"
import {
  addStaffSchema,
  roleSchema,
  type AddStaffForm,
  type RoleForm,
} from "../schemas"

/** The console roles, each with what it may do. */
function RoleChoices({
  value,
  onChange,
}: {
  value: StaffRole
  onChange: (role: StaffRole) => void
}) {
  const t = useTranslations("admin.users")
  const tRoles = useTranslations("admin.menu.roles")
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("role")}</legend>
      <RadioGroup
        aria-label={t("role")}
        value={value}
        onValueChange={(role) => onChange(role as StaffRole)}
      >
        {STAFF_ROLES.map((role) => (
          <Label
            key={role}
            className="flex items-start gap-3 rounded-lg border p-3 font-normal has-data-checked:border-primary"
          >
            <RadioGroupItem value={role} className="mt-0.5" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{tRoles(role)}</span>
              <span className="text-muted-foreground">
                {t(`roleHints.${role}`)}
              </span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </fieldset>
  )
}

const EMPTY: AddStaffForm = { name: "", email: "", platformRole: "support" }

/**
 * Adds someone to the platform team. They get a temporary password, shown
 * once, and choose their own at the first sign-in.
 */
export function AddStaffSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("admin.users")
  const queryClient = useQueryClient()
  const [added, setAdded] = useState<CreatedUserDto | null>(null)

  const sheet = useMutationForm({
    schema: addStaffSchema,
    defaultValues: EMPTY,
    messages: { EMAIL_TAKEN: t("errors.emailTaken") },
    submit: (form) => platformUserCreate(form),
    onSuccess: async (user) => {
      await invalidateApi(
        queryClient,
        "/api/platform/users",
        "/api/platform/audit-logs"
      )
      onOpenChange(false)
      setAdded(user)
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control } = sheet.form
  return (
    <>
      <FormSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("add")}
        description={t("addHint")}
        form={sheet}
        submitLabel={t("add")}
      >
        {(["name", "email"] as const).map((name) => {
          const error = sheet.errorOf(name)
          return (
            <FormField
              key={name}
              id={`staff-${name}`}
              label={t(name)}
              error={error}
            >
              <Input
                id={`staff-${name}`}
                type={name === "email" ? "email" : "text"}
                autoComplete="off"
                {...register(name)}
                {...ariaFor(`staff-${name}`, error)}
              />
            </FormField>
          )
        })}
        <Controller
          control={control}
          name="platformRole"
          render={({ field }) => (
            <RoleChoices value={field.value} onChange={field.onChange} />
          )}
        />
      </FormSheet>
      <Dialog
        open={added !== null}
        onOpenChange={(next) => {
          if (!next) setAdded(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("addedTitle")}</DialogTitle>
            <DialogDescription>
              {t("addedHint", { name: added?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <dl className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
            <div>
              <dt className="text-muted-foreground">{t("email")}</dt>
              <dd className="break-all">{added?.email}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("temporaryPassword")}
              </dt>
              <dd className="font-mono text-lg tracking-wider">
                {added?.temporaryPassword}
              </dd>
            </div>
          </dl>
          <DialogFooter>
            <Button onClick={() => setAdded(null)}>{t("close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Gives an account a console role, or another one. */
export function StaffRoleSheet({
  open,
  onOpenChange,
  user,
  messages,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User
  messages: Partial<Record<string, string>>
}) {
  const t = useTranslations("admin.users")
  const queryClient = useQueryClient()
  const held: RoleForm = {
    platformRole: STAFF_ROLES.find((r) => r === user.platformRole) ?? "support",
  }

  const sheet = useMutationForm({
    schema: roleSchema,
    defaultValues: held,
    messages,
    submit: (form) => platformUserUpdate(user.id, form),
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/platform/users",
        "/api/platform/audit-logs"
      )
      onOpenChange(false)
      toast.add({
        title: t("roleSaved", { name: user.name }),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(held)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("roleOf", { name: user.name })}
      description={t("roleHint")}
      form={sheet}
      submitLabel={t("save")}
    >
      <Controller
        control={sheet.form.control}
        name="platformRole"
        render={({ field }) => (
          <RoleChoices value={field.value} onChange={field.onChange} />
        )}
      />
    </FormSheet>
  )
}
