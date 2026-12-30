"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type {
  InviteResultDto,
  MemberDto,
  RoleListItemDto,
} from "~/api/generated/model"
import { userRoleSet } from "~/api/generated/tenant-user-roles"
import { inviteInvite } from "~/api/generated/tenant-users"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { inviteSchema, rolesSchema, type InviteForm } from "../schemas"
import { InviteResultDialog, type Invited } from "./invite-result-dialog"
import { RoleChoices } from "./role-choices"

const EMPTY: InviteForm = { name: "", email: "", phone: "", roleIds: [] }

/**
 * Invites someone who isn't in the staff directory, or before they are
 * (PRD 6.3): a link by email, or a one-time password for a phone number.
 */
export function InviteMemberSheet({
  open,
  onOpenChange,
  roles,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  roles: RoleListItemDto[] | undefined
}) {
  const t = useTranslations("members")
  const queryClient = useQueryClient()
  const [invited, setInvited] = useState<{
    result: InviteResultDto
    person: Invited
  } | null>(null)

  const sheet = useMutationForm({
    schema: inviteSchema,
    defaultValues: EMPTY,
    messages: {
      GRANT_EXCEEDS_OWN: t("errors.exceedsOwn"),
      ALREADY_MEMBER: t("errors.alreadyMember"),
      IDENTIFIER_CONFLICT: t("errors.identifierConflict"),
      PLAN_LIMIT_REACHED: t("errors.planUsers"),
    },
    submit: (form) =>
      inviteInvite({
        name: form.name,
        ...(form.email && { email: form.email }),
        ...(form.phone && { phone: form.phone }),
        roleIds: form.roleIds,
      }),
    onSuccess: async (result, form) => {
      await invalidateApi(queryClient, "/api/users")
      onOpenChange(false)
      setInvited({
        result,
        person: {
          name: form.name,
          email: form.email || null,
          phone: form.phone || null,
        },
      })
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
        title={t("invite.title")}
        description={t("invite.description")}
        form={sheet}
        submitLabel={t("invite.send")}
      >
        <FormField
          id="member-name"
          label={t("invite.name")}
          error={sheet.errorOf("name")}
        >
          <Input
            id="member-name"
            autoComplete="off"
            {...register("name")}
            {...ariaFor("member-name", sheet.errorOf("name"))}
          />
        </FormField>
        <FormField
          id="member-email"
          label={t("invite.email")}
          error={sheet.errorOf("email")}
        >
          <Input
            id="member-email"
            type="email"
            autoComplete="off"
            {...register("email")}
            {...ariaFor("member-email", sheet.errorOf("email"))}
          />
        </FormField>
        <FormField
          id="member-phone"
          label={t("invite.phone")}
          error={sheet.errorOf("phone")}
        >
          <Input
            id="member-phone"
            type="tel"
            autoComplete="off"
            {...register("phone")}
            {...ariaFor("member-phone", sheet.errorOf("phone"))}
          />
        </FormField>
        <p className="text-sm text-muted-foreground">{t("invite.how")}</p>
        <Controller
          control={control}
          name="roleIds"
          render={({ field }) => (
            <RoleChoices
              roles={roles}
              value={field.value}
              onChange={field.onChange}
              error={sheet.errorOf("roleIds")}
            />
          )}
        />
      </FormSheet>
      <InviteResultDialog
        result={invited?.result ?? null}
        person={invited?.person ?? { name: "", email: null, phone: null }}
        onClose={() => setInvited(null)}
      />
    </>
  )
}

/** A member's roles, saved together (`PUT /users/:id/roles`). */
export function MemberRolesSheet({
  open,
  onOpenChange,
  member,
  roles,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  member: MemberDto
  roles: RoleListItemDto[] | undefined
}) {
  const t = useTranslations("members")
  const queryClient = useQueryClient()
  // Portal roles aren't in the list but stay in the value, so they're kept.
  const held = { roleIds: member.roles.map((role) => role.id) }

  const sheet = useMutationForm({
    schema: rolesSchema,
    defaultValues: held,
    messages: {
      GRANT_EXCEEDS_OWN: t("errors.exceedsOwn"),
      LAST_ADMIN_ROLE: t("errors.lastAdminRole"),
      ADMIN_ONLY: t("errors.adminOnly"),
    },
    submit: (form) => userRoleSet(member.id, form),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/users")
      onOpenChange(false)
      toast.add({ title: t("roles.saved"), type: "success", timeout: 4000 })
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(held)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, member])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("roles.title", { name: member.name })}
      description={t("roles.description")}
      form={sheet}
      submitLabel={t("roles.save")}
    >
      <Controller
        control={sheet.form.control}
        name="roleIds"
        render={({ field }) => (
          <RoleChoices
            roles={roles}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </FormSheet>
  )
}
