"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { PermissionGroupDto, RoleListItemDto } from "~/api/generated/model"
import { usePermissionGetCatalog } from "~/api/generated/tenant-permissions"
import {
  roleRemove,
  roleSetPermissions,
  useRoleFindOne,
} from "~/api/generated/tenant-roles"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { useHasModule } from "~/features/access/module-gate"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { authKeys } from "~/features/auth/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRecordCrumb } from "~/features/shell/record-crumb"
import { useRoleLabel } from "~/features/shell/role-label"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { isPortalRole } from "../permissions"
import { PermissionMatrix } from "./permission-matrix"
import { RoleSheet } from "./role-sheet"

/** The admin role always holds every staff permission (backend rule). */
const isAdminRole = (role: RoleListItemDto) =>
  role.isSystem && role.name === "admin"

/**
 * `/app/admin/roles/<id>` (PRD 6.3): what a role may do. Built-in roles
 * can be adjusted too, except the admin role and the portal ones; anyone
 * who can't edit this role sees it as a list.
 */
export function RoleDetail({ id }: { id: string }) {
  const t = useTranslations("roles")
  const ta = useTranslations("apiErrors")
  const label = useRoleLabel()
  const role = useRoleFindOne(id, { query: { retry: false } })
  const catalog = usePermissionGetCatalog({ query: { staleTime: Infinity } })
  useRecordCrumb(role.data && label(role.data.name))

  const error = role.error ?? catalog.error
  if (isApiError(error) && error.status === 403) return <NoAccess />
  // 400: not an id at all (a mistyped link); 404: no such role.
  if (isApiError(error) && (error.status === 404 || error.status === 400)) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("notFoundTitle")}</EmptyTitle>
          <EmptyDescription>{t("notFoundBody")}</EmptyDescription>
        </EmptyHeader>
        <Link
          href="/app/admin/roles"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("back")}
        </Link>
      </Empty>
    )
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(error))}</p>
        <Button
          variant="outline"
          onClick={() => {
            void role.refetch()
            void catalog.refetch()
          }}
        >
          {t("retry")}
        </Button>
      </div>
    )
  }
  if (!role.data || !catalog.data) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-20" />
        <Skeleton className="h-96" />
      </div>
    )
  }
  return <Loaded role={role.data} catalog={catalog.data} />
}

function Loaded({
  role,
  catalog,
}: {
  role: RoleListItemDto
  catalog: PermissionGroupDto[]
}) {
  const t = useTranslations("roles")
  const tf = useTranslations("forms")
  const ta = useTranslations("apiErrors")
  const label = useRoleLabel()
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const inPlan = useHasModule("custom_roles")

  const mayManage = can(permissions, "roles:manage")
  const locked = isAdminRole(role) || isPortalRole(role)
  const editable = mayManage && role.assignable && !locked
  const name = label(role.name)

  // Keys a later version retired are dropped with the next save.
  const known = new Set(catalog.flatMap((g) => g.permissions.map((p) => p.key)))
  const saved = new Set(role.permissions.filter((key) => known.has(key)))
  // Null until something is changed.
  const [draft, setDraft] = useState<Set<string> | null>(null)
  const held = draft ?? saved
  const changes = [...new Set([...held, ...saved])].filter(
    (key) => held.has(key) !== saved.has(key)
  ).length
  useUnsavedChanges(changes > 0)

  const [sheet, setSheet] = useState<{ mode: "copy" | "edit"; open: boolean }>({
    mode: "copy",
    open: false,
  })
  const [deleting, setDeleting] = useState(false)

  const errorText = (error: unknown) =>
    isApiError(error) && error.code === "GRANT_EXCEEDS_OWN"
      ? t("errors.exceedsOwn")
      : ta(apiErrorMessage(error))
  /** The signed-in member may hold this role: their menus follow. */
  const refresh = async () => {
    await invalidateApi(queryClient, "/api/roles", "/api/users")
    await queryClient.invalidateQueries({ queryKey: authKeys.me })
  }

  const save = useMutation({
    mutationFn: () => roleSetPermissions(role.id, { permissions: [...held] }),
    onSuccess: async () => {
      await refresh()
      setDraft(null)
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
    },
  })
  const remove = useMutation({
    mutationFn: () => roleRemove(role.id, { force: "true" }),
    onSuccess: async () => {
      router.push("/app/admin/roles")
      toast.add({
        title: t("deleted", { name }),
        type: "success",
        timeout: 4000,
      })
      await refresh()
    },
  })

  const why = locked
    ? isAdminRole(role)
      ? t("lockedAdmin")
      : t("lockedPortal")
    : mayManage && !role.assignable
      ? t("errors.exceedsOwn")
      : null

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            {name}
          </h1>
          {!role.isSystem && role.description && (
            <p className="text-muted-foreground">{role.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">
              {role.isSystem ? t("kindBuiltIn") : t("kindOwn")}
            </Badge>
            <Badge variant="outline">
              {isPortalRole(role) ? t("portalOnly") : t(`scopes.${role.scope}`)}
            </Badge>
            <span className="text-muted-foreground">
              {t("people", {
                count: role.memberCount,
                shown: f.number(role.memberCount),
              })}
            </span>
          </div>
        </div>
        {mayManage && role.assignable && (
          <div className="flex flex-wrap gap-2">
            {!isPortalRole(role) && inPlan && (
              <Button
                variant="outline"
                focusableWhenDisabled
                disabled={changes > 0}
                onClick={() => setSheet({ mode: "copy", open: true })}
              >
                {t("copy")}
              </Button>
            )}
            {!role.isSystem && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setSheet({ mode: "edit", open: true })}
                >
                  {t("editDetails")}
                </Button>
                <Button variant="outline" onClick={() => setDeleting(true)}>
                  {t("delete")}
                </Button>
              </>
            )}
          </div>
        )}
      </header>
      {why && <p className="text-sm text-muted-foreground">{why}</p>}
      {editable && (
        <p className="text-sm text-muted-foreground">{t("editHint")}</p>
      )}
      {!editable && saved.size === 0 ? (
        <p>{t("nothing")}</p>
      ) : (
        <PermissionMatrix
          catalog={catalog}
          held={held}
          grantable={(key) => permissions.isAdmin || can(permissions, key)}
          onChange={
            editable
              ? (next) => {
                  save.reset()
                  setDraft(next)
                }
              : undefined
          }
        />
      )}
      {changes > 0 && (
        <div
          role="region"
          aria-label={t("unsaved")}
          className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-popover p-3 shadow-lg"
        >
          <p className="text-sm" role={save.error ? "alert" : "status"}>
            {save.error
              ? errorText(save.error)
              : t("changes", { count: changes, shown: f.number(changes) })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                save.reset()
                setDraft(null)
              }}
            >
              {t("discard")}
            </Button>
            <Button
              focusableWhenDisabled
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? tf("saving") : t("save")}
            </Button>
          </div>
        </div>
      )}
      <RoleSheet
        mode={sheet.mode}
        role={role}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        onSaved={(next) => {
          if (sheet.mode === "copy") router.push(`/app/admin/roles/${next.id}`)
        }}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => {
          remove.reset()
          setDeleting(open)
        }}
        title={t("deleteTitle", { name })}
        description={t("deleteBody", {
          count: role.memberCount,
          shown: f.number(role.memberCount),
        })}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? errorText(remove.error) : null}
        onConfirm={() => remove.mutate()}
      />
    </div>
  )
}
