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

import {
  MembershipStatus,
  type InviteResultDto,
  type MemberDto,
} from "~/api/generated/model"
import { useRoleFindAll } from "~/api/generated/tenant-roles"
import {
  inviteReinvite,
  orgUserGrantAdmin,
  orgUserRemove,
  orgUserRevokeAdmin,
  orgUserUpdate,
  useOrgUserFindAll,
} from "~/api/generated/tenant-users"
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
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRoleLabel } from "~/features/shell/role-label"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { InviteResultDialog } from "./invite-result-dialog"
import { InviteMemberSheet, MemberRolesSheet } from "./member-sheets"

const STATUSES = Object.values(MembershipStatus)
const col = columnHelper<MemberDto>()

const TONES: Record<MembershipStatus, "secondary" | "destructive" | "outline"> =
  {
    active: "secondary",
    pending: "outline",
    suspended: "destructive",
    deactivated: "outline",
  }

/** Changes asked about first; each is one call. */
const CHANGES = {
  suspend: (id: string) =>
    orgUserUpdate(id, { status: MembershipStatus.suspended }),
  reactivate: (id: string) =>
    orgUserUpdate(id, { status: MembershipStatus.active }),
  grantAdmin: (id: string) => orgUserGrantAdmin(id),
  revokeAdmin: (id: string) => orgUserRevokeAdmin(id),
  remove: (id: string) => orgUserRemove(id),
}
type Change = keyof typeof CHANGES

const ERRORS = {
  GRANT_EXCEEDS_OWN: "exceedsOwn",
  ADMIN_ONLY: "adminOnly",
  OWNER_PROTECTED: "owner",
  OWN_ACCESS: "self",
  PASSWORD_ALREADY_SET: "hasPassword",
  // Only granting school admin runs into a limit here.
  PLAN_LIMIT_REACHED: "planAdmins",
} as const

/**
 * `/app/admin/users` (PRD 6.3): everyone who can sign in here, with their
 * roles and status. Staff first; guardians and students are a filter away,
 * as they outnumber everyone else. What may be done to a member comes from
 * the backend (`canManage`), so nothing is offered that it would refuse.
 */
export function MembersList() {
  const t = useTranslations("members")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const roleLabel = useRoleLabel()
  const permissions = usePermissions()
  const queryClient = useQueryClient()

  const list = useListParams({
    q: parseAsString,
    kind: parseAsStringLiteral(["family", "all"]),
    role: parseAsString,
    status: parseAsStringLiteral(STATUSES),
  })
  const { q, kind, role, status } = list.filters
  const query = useOrgUserFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(q && { q }),
      ...(kind !== "all" && { kind: kind ?? "staff" }),
      ...(role && { roleId: role }),
      ...(status && { status }),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const roles = useRoleFindAll({
    query: { enabled: can(permissions, "roles:read") },
  }).data

  const [inviting, setInviting] = useState(false)
  // Kept after closing, so the panels don't empty while they slide out.
  const [editing, setEditing] = useState<MemberDto | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [asking, setAsking] = useState<{
    change: Change
    member: MemberDto
  } | null>(null)
  const [askOpen, setAskOpen] = useState(false)
  const [reinvited, setReinvited] = useState<{
    result: InviteResultDto
    member: MemberDto
  } | null>(null)

  const errorText = (error: unknown) => {
    const key = isApiError(error)
      ? ERRORS[error.code as keyof typeof ERRORS]
      : undefined
    return key ? t(`errors.${key}`) : ta(apiErrorMessage(error))
  }
  const refresh = () => invalidateApi(queryClient, "/api/users")

  const change = useMutation({
    mutationFn: async (asked: { change: Change; member: MemberDto }) => {
      await CHANGES[asked.change](asked.member.id)
    },
    onSuccess: async (_, asked) => {
      await refresh()
      setAskOpen(false)
      toast.add({
        title: t(`changes.${asked.change}.done`, { name: asked.member.name }),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const reinvite = useMutation({
    mutationFn: (member: MemberDto) => inviteReinvite(member.id),
    onSuccess: async (result, member) => {
      setReinvited({ result, member })
      await refresh()
    },
    onError: (error) =>
      toast.add({ title: errorText(error), type: "error", timeout: 6000 }),
  })

  const ask = (next: Change, member: MemberDto) => {
    change.reset()
    setAsking({ change: next, member })
    setAskOpen(true)
  }

  /** What the signed-in member may do to this one, in menu order. */
  const actionsFor = (member: MemberDto) => {
    if (!member.canManage) return []
    const has = (key: string) => can(permissions, key)
    const items: { id: string; label: string; run: () => void }[] = []
    const changeItem = (id: Change) =>
      items.push({
        id,
        label: t(`changes.${id}.action`),
        run: () => ask(id, member),
      })
    if (has("roles:assign") && has("roles:read")) {
      items.push({
        id: "roles",
        label: t("roles.action"),
        run: () => {
          setEditing(member)
          setEditOpen(true)
        },
      })
    }
    if (member.canReinvite && has("users:create")) {
      items.push({
        id: "reinvite",
        label: member.email ? t("reinviteEmail") : t("reinviteSlip"),
        run: () => reinvite.mutate(member),
      })
    }
    if (permissions.isAdmin) {
      if (member.isAdmin) changeItem("revokeAdmin")
      else if (member.status === "active") changeItem("grantAdmin")
    }
    if (has("users:update")) {
      if (member.status === "active") changeItem("suspend")
      else if (member.status !== "pending") changeItem("reactivate")
    }
    if (has("users:delete")) changeItem("remove")
    return items
  }

  const columns = [
    col.accessor("name", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row: { original: member } }) => (
        <span className="flex flex-col">
          <span className="font-medium">{member.name}</span>
          <span className="text-sm break-all text-muted-foreground">
            {member.email ?? member.phone}
          </span>
        </span>
      ),
    }),
    col.accessor("roles", {
      header: t("role"),
      cell: ({ row: { original: member } }) => (
        <span className="flex flex-wrap gap-1">
          {member.isOwner ? (
            <Badge>{t("owner")}</Badge>
          ) : (
            member.isAdmin && <Badge>{t("fullAccess")}</Badge>
          )}
          {member.roles
            // The owner and school admins hold everything already.
            .filter((held) => !(member.isAdmin && held.name === "admin"))
            .map((held) => (
              <Badge key={held.id} variant="secondary">
                {roleLabel(held.name)}
              </Badge>
            ))}
          {!member.isAdmin && member.roles.length === 0 && (
            <span className="text-muted-foreground">{t("noRole")}</span>
          )}
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ row: { original: member } }) => (
        <Badge variant={TONES[member.status]}>
          {t(`statuses.${member.status}`)}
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
      cell: ({ row: { original: member } }) => {
        const actions = actionsFor(member)
        if (!actions.length) return null
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("actionsFor", { name: member.name })}
                />
              }
            >
              <MoreHorizontalIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-48">
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  variant={action.id === "remove" ? "destructive" : "default"}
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
  ] satisfies DataTableColumn<MemberDto>[]

  const inviteButton = can(permissions, "users:create") &&
    can(permissions, "roles:read") && (
      <Button className="sm:ml-auto" onClick={() => setInviting(true)}>
        <PlusIcon data-icon="inline-start" />
        {t("invite.action")}
      </Button>
    )

  return (
    <>
      <DataTable
        caption={t("caption")}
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
        empty={{ title: t("emptyTitle"), description: t("emptyDescription") }}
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
              options={(["family", "all"] as const).map((value) => ({
                value,
                label: t(`kinds.${value}`),
              }))}
            />
            {roles && (
              <SelectFilter
                label={t("role")}
                allLabel={tTable("all")}
                value={role}
                onChange={(value) => list.setFilter("role", value)}
                options={roles.map((r) => ({
                  value: r.id,
                  label: roleLabel(r.name),
                }))}
              />
            )}
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            {inviteButton}
          </>
        }
      />
      <InviteMemberSheet
        open={inviting}
        onOpenChange={setInviting}
        roles={roles}
      />
      {editing && (
        <MemberRolesSheet
          open={editOpen}
          onOpenChange={setEditOpen}
          member={editing}
          roles={roles}
        />
      )}
      {asking && (
        <ConfirmDialog
          open={askOpen}
          onOpenChange={setAskOpen}
          title={t(`changes.${asking.change}.title`, {
            name: asking.member.name,
          })}
          description={t(`changes.${asking.change}.body`)}
          confirmLabel={t(`changes.${asking.change}.action`)}
          destructive={
            asking.change !== "grantAdmin" && asking.change !== "reactivate"
          }
          pending={change.isPending}
          error={change.error ? errorText(change.error) : null}
          onConfirm={() => change.mutate(asking)}
        />
      )}
      <InviteResultDialog
        result={reinvited?.result ?? null}
        person={reinvited?.member ?? { name: "", email: null, phone: null }}
        onClose={() => setReinvited(null)}
      />
    </>
  )
}
