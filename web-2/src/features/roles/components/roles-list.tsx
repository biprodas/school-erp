"use client"

import { PlusIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { RoleListItemDto } from "~/api/generated/model"
import { useRoleFindAll } from "~/api/generated/tenant-roles"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { can } from "~/features/access/permissions"
import { useHasModule } from "~/features/access/module-gate"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRoleLabel } from "~/features/shell/role-label"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { isPortalRole } from "../permissions"
import { RoleSheet } from "./role-sheet"

/**
 * `/app/admin/roles` (PRD 6.3): the school's own roles and the built-in
 * ones, with how many people hold each. A role opens to its permissions.
 * Making roles needs the plan's custom roles; reading them doesn't.
 */
export function RolesList() {
  const t = useTranslations("roles")
  const ta = useTranslations("apiErrors")
  const router = useRouter()
  const mayManage = can(usePermissions(), "roles:manage")
  const inPlan = useHasModule("custom_roles")
  const query = useRoleFindAll()
  const [adding, setAdding] = useState(false)

  if (isApiError(query.error) && query.error.status === 403) return <NoAccess />
  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(query.error))}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }
  if (!query.data) {
    return (
      <div role="status" aria-label={t("loading")}>
        <Skeleton className="h-96" />
      </div>
    )
  }

  const own = query.data.filter((role) => !role.isSystem)
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="own-roles" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="own-roles" className="font-medium">
            {t("own")}
          </h2>
          {mayManage && inPlan && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          )}
        </div>
        {mayManage && inPlan === false && (
          <p className="text-sm text-muted-foreground">{t("notInPlan")}</p>
        )}
        {own.length > 0 ? (
          <RoleRows roles={own} />
        ) : (
          inPlan !== false && (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              {t("ownEmpty")}
            </p>
          )
        )}
      </section>
      <section aria-labelledby="built-in-roles" className="flex flex-col gap-3">
        <h2 id="built-in-roles" className="font-medium">
          {t("builtIn")}
        </h2>
        <RoleRows roles={query.data.filter((role) => role.isSystem)} />
      </section>
      <RoleSheet
        mode="create"
        role={null}
        open={adding}
        onOpenChange={setAdding}
        onSaved={(role) => router.push(`/app/admin/roles/${role.id}`)}
      />
    </div>
  )
}

function RoleRows({ roles }: { roles: RoleListItemDto[] }) {
  const t = useTranslations("roles")
  const label = useRoleLabel()
  const f = useSchoolFormat()
  return (
    <ul className="flex flex-col divide-y rounded-xl border bg-card">
      {roles.map((role) => (
        <li key={role.id}>
          <Link
            href={`/app/admin/roles/${role.id}`}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset"
          >
            <span className="flex min-w-0 flex-col">
              <span className="font-medium">{label(role.name)}</span>
              {!role.isSystem && role.description && (
                <span className="text-muted-foreground">
                  {role.description}
                </span>
              )}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
              {role.scope === "assigned" && (
                <Badge variant="outline">{t("ownSectionsOnly")}</Badge>
              )}
              {isPortalRole(role) && (
                <Badge variant="outline">{t("portalOnly")}</Badge>
              )}
              <span>
                {t("people", {
                  count: role.memberCount,
                  shown: f.number(role.memberCount),
                })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
