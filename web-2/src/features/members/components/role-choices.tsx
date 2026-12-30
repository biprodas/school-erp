"use client"

import { useTranslations } from "next-intl"
import { useId } from "react"

import type { RoleListItemDto } from "~/api/generated/model"
import { Checkbox } from "~/components/ui/checkbox"
import { FieldError } from "~/components/ui/field"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import { isPortalRole } from "~/features/roles/permissions"
import { useRoleLabel } from "~/features/shell/role-label"

/**
 * The staff roles as checkboxes. One the signed-in member couldn't give
 * (`assignable`, worked out by the backend) is off, and says why.
 */
export function RoleChoices({
  roles,
  value,
  onChange,
  error,
}: {
  /** Undefined while they load. */
  roles: RoleListItemDto[] | undefined
  value: string[]
  onChange: (roleIds: string[]) => void
  error?: string
}) {
  const t = useTranslations("members.roles")
  const label = useRoleLabel()
  const id = useId()
  // Guardians and students get theirs from their records, not by hand.
  const staff = roles?.filter((role) => !isPortalRole(role))
  const blocked = staff?.some((role) => !role.assignable)

  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={
        [error && `${id}-error`, blocked && `${id}-hint`]
          .filter(Boolean)
          .join(" ") || undefined
      }
    >
      <legend className="mb-2 text-sm font-medium">{t("legend")}</legend>
      {!staff && <Skeleton aria-hidden className="h-40" />}
      {staff?.map((role) => (
        <Label
          key={role.id}
          className="flex items-start gap-3 rounded-lg border p-3 font-normal has-data-checked:border-primary"
        >
          <Checkbox
            className="mt-0.5"
            checked={value.includes(role.id)}
            disabled={!role.assignable}
            onCheckedChange={(checked) =>
              onChange(
                checked === true
                  ? [...value, role.id]
                  : value.filter((held) => held !== role.id)
              )
            }
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium">{label(role.name)}</span>
            {role.scope === "assigned" && (
              <span className="text-muted-foreground">{t("ownSections")}</span>
            )}
            {!role.isSystem && role.description && (
              <span className="text-muted-foreground">{role.description}</span>
            )}
          </span>
        </Label>
      ))}
      {blocked && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t("exceedsOwn")}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </fieldset>
  )
}
