"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import { UserStatus, type User } from "~/api/generated/model"
import {
  platformUserUpdate,
  usePlatformUserFindAll,
} from "~/api/generated/platform-users"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import {
  SearchFilter,
  SelectFilter,
} from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { toast } from "~/components/ui/toast"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { STAFF_ROLES } from "../../access/permissions"
import { usePlatformCan, usePlatformUserId } from "../../access/platform-access"
import { useConsoleFormat } from "../../use-console-format"
import { AddStaffSheet, StaffRoleSheet } from "./staff-sheets"

const col = columnHelper<User>()

const TONES: Record<UserStatus, "secondary" | "destructive" | "outline"> = {
  active: "secondary",
  pending: "outline",
  suspended: "destructive",
  deactivated: "outline",
  banned: "destructive",
}

/** Changes asked about first; each is one call. */
const CHANGES = {
  suspend: { status: UserStatus.suspended },
  reactivate: { status: UserStatus.active },
  // The account stays, with whatever it has in schools.
  removeRole: { platformRole: "user" },
} as const
type Change = keyof typeof CHANGES

/**
 * `/users` (PRD 6.1): the platform team first, every account a filter away
 * to give someone a role. Only super admins change anyone, and nobody
 * themselves; the backend keeps the last active super admin.
 */
export function PlatformUsersList() {
  const t = useTranslations("admin.users")
  const tRoles = useTranslations("admin.menu.roles")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useConsoleFormat()
  const canManage = usePlatformCan()("platform_users:manage")
  const me = usePlatformUserId()
  const queryClient = useQueryClient()

  const list = useListParams({
    q: parseAsString,
    kind: parseAsStringLiteral(["all"]),
    role: parseAsStringLiteral(STAFF_ROLES),
  })
  const { q, kind, role } = list.filters
  const query = usePlatformUserFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(q && { q }),
      ...(kind !== "all" && { kind: "staff" as const }),
      ...(role && { platformRole: role }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const [adding, setAdding] = useState(false)
  // Kept after closing, so the panels don't empty while they slide out.
  const [editing, setEditing] = useState<User | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [asking, setAsking] = useState<{ change: Change; user: User } | null>(
    null
  )
  const [askOpen, setAskOpen] = useState(false)

  const messages: Partial<Record<string, string>> = {
    LAST_SUPER_ADMIN: t("errors.lastSuperAdmin"),
    CANNOT_CHANGE_OWN_ACCESS: t("errors.self"),
  }
  const change = useMutation({
    mutationFn: (asked: { change: Change; user: User }) =>
      platformUserUpdate(asked.user.id, CHANGES[asked.change]),
    onSuccess: async (_, asked) => {
      await invalidateApi(
        queryClient,
        "/api/platform/users",
        "/api/platform/audit-logs"
      )
      setAskOpen(false)
      toast.add({
        title: t(`changes.${asked.change}.done`, { name: asked.user.name }),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const changeError = change.error
    ? (isApiError(change.error) && messages[change.error.code]) ||
      ta(apiErrorMessage(change.error))
    : null

  const ask = (next: Change, user: User) => {
    change.reset()
    setAsking({ change: next, user })
    setAskOpen(true)
  }

  const actionsFor = (user: User) => {
    if (!canManage || user.id === me) return []
    const staff = user.platformRole !== "user"
    const asks = (id: Change) => ({
      id,
      label: t(`changes.${id}.action`),
      run: () => ask(id, user),
    })
    return [
      {
        id: "role",
        label: staff ? t("changeRole") : t("giveRole"),
        run: () => {
          setEditing(user)
          setEditOpen(true)
        },
      },
      ...(user.status === "active" ? [asks("suspend")] : []),
      ...(user.status === "suspended" ? [asks("reactivate")] : []),
      ...(staff ? [asks("removeRole")] : []),
    ]
  }

  const columns = [
    col.accessor("name", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row: { original: user } }) => (
        <span className="flex flex-col">
          <span className="font-medium">
            {user.id === me ? t("you", { name: user.name }) : user.name}
          </span>
          <span className="text-sm break-all text-muted-foreground">
            {user.email ?? user.phone}
          </span>
        </span>
      ),
    }),
    col.accessor("platformRole", {
      header: t("role"),
      cell: ({ getValue }) => {
        const held = STAFF_ROLES.find((r) => r === getValue())
        return held ? (
          <Badge variant={held === "super_admin" ? "default" : "secondary"}>
            {tRoles(held)}
          </Badge>
        ) : (
          <span className="text-muted-foreground">{t("noRole")}</span>
        )
      },
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ row: { original: user } }) => (
        <Badge variant={TONES[user.status]}>
          {t(`statuses.${user.status}`)}
        </Badge>
      ),
    }),
    col.accessor("createdAt", {
      header: t("added"),
      cell: ({ getValue }) => f.date(getValue()),
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">{t("actions")}</span>,
      enableHiding: false,
      cell: ({ row: { original: user } }) => {
        const actions = actionsFor(user)
        if (!actions.length) return null
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("actionsFor", { name: user.name })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-48">
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  variant={
                    action.id === "removeRole" ? "destructive" : "default"
                  }
                  onClick={action.run}
                >
                  {action.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    }),
  ] satisfies DataTableColumn<User>[]

  return (
    <>
      <p className="mb-4 max-w-prose text-sm text-muted-foreground">
        {canManage ? t("rule") : t("readOnly")}
      </p>
      <DataTable
        caption={t("title")}
        columns={columns}
        data={query.data}
        getRowId={(row) => row.id}
        paging={list}
        isPending={query.isPending}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error}
        onRetry={() => void query.refetch()}
        filtered={list.filtered}
        onClearFilters={list.clearFilters}
        empty={{ title: t("emptyTitle") }}
        toolbar={
          <>
            <SearchFilter
              label={t("search")}
              placeholder={t("searchPlaceholder")}
              value={q}
              onChange={(value) =>
                list.setFilter("q", value, { replace: true })
              }
            />
            <SelectFilter
              label={t("kind")}
              allLabel={t("kinds.staff")}
              value={kind}
              onChange={(value) => list.setFilter("kind", value)}
              options={[{ value: "all", label: t("kinds.all") }]}
            />
            <SelectFilter
              label={t("role")}
              allLabel={tTable("all")}
              value={role}
              onChange={(value) => list.setFilter("role", value)}
              options={STAFF_ROLES.map((value) => ({
                value,
                label: tRoles(value),
              }))}
            />
            {canManage && (
              <Button className="sm:ml-auto" onClick={() => setAdding(true)}>
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            )}
          </>
        }
      />
      {canManage && <AddStaffSheet open={adding} onOpenChange={setAdding} />}
      {editing && (
        <StaffRoleSheet
          open={editOpen}
          onOpenChange={setEditOpen}
          user={editing}
          messages={messages}
        />
      )}
      {asking && (
        <ConfirmDialog
          open={askOpen}
          onOpenChange={setAskOpen}
          title={t(`changes.${asking.change}.title`, {
            name: asking.user.name,
          })}
          description={t(`changes.${asking.change}.body`)}
          confirmLabel={t(`changes.${asking.change}.action`)}
          destructive={asking.change !== "reactivate"}
          pending={change.isPending}
          error={changeError}
          onConfirm={() => change.mutate(asking)}
        />
      )}
    </>
  )
}
