"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { z } from "zod/mini"

import type { EmployeeDetailDto, InviteResultDto } from "~/api/generated/model"
import { employeeInvite } from "~/api/generated/tenant-employees"
import { useRoleFindAll } from "~/api/generated/tenant-roles"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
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
import { NativeSelectOption } from "~/components/ui/native-select"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"

const inviteSchema = z.object({ roleId: z.string() })

/**
 * "Invite to sign in" (PRD 6.3): an activation link to their email, or a
 * printed-slip password when they only have a phone. The role defaults
 * to the designation's; only roles the inviter holds are accepted.
 */
export function InviteSheet({
  open,
  onOpenChange,
  employee,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: EmployeeDetailDto
}) {
  const t = useTranslations("staff.invite")
  const queryClient = useQueryClient()
  const canReadRoles = allows(usePermissions(), { permission: "roles:read" })
  const roles = useRoleFindAll({
    query: {
      enabled: open && canReadRoles,
      select: (all) =>
        all.filter(
          (role) => !role.permissions.some((p) => p.startsWith("portal:"))
        ),
    },
  })
  const defaultRoleId = employee.designation?.defaultRoleId ?? ""
  const [result, setResult] = useState<InviteResultDto | null>(null)

  const sheet = useMutationForm({
    schema: inviteSchema,
    defaultValues: { roleId: defaultRoleId },
    submit: ({ roleId }) =>
      employeeInvite(employee.id, roleId ? { roleIds: [roleId] } : {}),
    messages: {
      ROLE_REQUIRED: t("roleRequired"),
      IDENTIFIER_REQUIRED: t("contactRequired"),
      EMPLOYEE_ALREADY_LINKED: t("alreadyLinked"),
      USER_ALREADY_LINKED: t("accountLinkedElsewhere"),
      GRANT_EXCEEDS_OWN: t("roleExceedsOwn"),
      PLAN_LIMIT_REACHED: t("planLimit"),
    },
    onSuccess: async (invited) => {
      await invalidateApi(queryClient, "/api/employees", "/api/users")
      onOpenChange(false)
      setResult(invited)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard({ roleId: defaultRoleId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultRoleId])

  const how = employee.email
    ? t("byEmail", { email: employee.email })
    : t("bySlip", { phone: employee.phone ?? "" })

  return (
    <>
      <FormSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("title", { name: employee.fullName })}
        description={how}
        form={sheet}
        submitLabel={t("send")}
      >
        {canReadRoles ? (
          <FormField
            id="invite-role"
            label={t("role")}
            error={sheet.errorOf("roleId")}
          >
            <FormSelect
              id="invite-role"
              control={sheet.form.control}
              name="roleId"
              aria-describedby="invite-role-hint"
            >
              <NativeSelectOption value="">
                {t("chooseRole")}
              </NativeSelectOption>
              {(roles.data ?? []).map((role) => (
                <NativeSelectOption key={role.id} value={role.id}>
                  {role.name}
                </NativeSelectOption>
              ))}
            </FormSelect>
            <p id="invite-role-hint" className="text-sm text-muted-foreground">
              {employee.designation?.defaultRole
                ? t("roleFromDesignation", {
                    designation: employee.designation.title,
                  })
                : t("roleHint")}
            </p>
          </FormField>
        ) : (
          <p className="text-sm">
            {employee.designation?.defaultRole
              ? t("roleWillBe", { role: employee.designation.defaultRole.name })
              : t("roleFromDesignationOnly")}
          </p>
        )}
      </FormSheet>
      <InviteResultDialog
        result={result}
        employee={employee}
        onClose={() => setResult(null)}
      />
    </>
  )
}

/** What happened: a link sent, a slip password to hand over, or added. */
function InviteResultDialog({
  result,
  employee,
  onClose,
}: {
  result: InviteResultDto | null
  employee: EmployeeDetailDto
  onClose: () => void
}) {
  const t = useTranslations("staff.invite")
  return (
    <Dialog
      open={result !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("doneTitle")}</DialogTitle>
          <DialogDescription>
            {result?.delivery === "email"
              ? t("sentEmail", { email: employee.email ?? "" })
              : result?.delivery === "slip"
                ? t("slipReady", { name: employee.fullName })
                : t("existingAccount", { name: employee.fullName })}
          </DialogDescription>
        </DialogHeader>
        {result?.temporaryPassword && (
          <div className="flex flex-col gap-1 rounded-lg border p-3">
            <span className="text-muted-foreground">
              {t("slipFor", { phone: employee.phone ?? "" })}
            </span>
            <span
              className="font-mono text-lg tracking-wider"
              aria-label={t("temporaryPassword")}
            >
              {result.temporaryPassword}
            </span>
            <span className="text-muted-foreground">{t("slipHint")}</span>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>{t("close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
