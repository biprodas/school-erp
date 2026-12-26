"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { Department } from "~/api/generated/model"
import {
  departmentRemove,
  useDepartmentFindAll,
} from "~/api/generated/tenant-departments"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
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
import { Can } from "~/features/access/can"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { DepartmentSheet } from "./department-sheet"

const STATUSES = ["active", "inactive"] as const

const col = columnHelper<Department>()

/** `/dashboard/staff/departments`: the school's departments (PRD 6.4). */
export function DepartmentsList() {
  const t = useTranslations("staff.departments")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const canEdit = allows(permissions, { permission: "departments:update" })
  const canDelete = allows(permissions, { permission: "departments:delete" })
  const queryClient = useQueryClient()

  const list = useListParams({ status: parseAsStringLiteral(STATUSES) })
  const { status } = list.filters
  const query = useDepartmentFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(status && { isActive: status === "active" }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  // The sheet edits `editing`, or adds a department when it is null.
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<Department | null>(null)
  const openSheet = (department: Department | null) => {
    setEditing(department)
    setSheetOpen(true)
  }

  const [deleting, setDeleting] = useState<Department | null>(null)
  const remove = useMutation({
    mutationFn: (department: Department) => departmentRemove(department.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/departments")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })

  const columns = [
    col.accessor("name", { header: t("name"), enableHiding: false }),
    col.accessor("code", {
      header: t("code"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor("description", {
      header: t("details"),
      cell: ({ getValue }) => (
        <span className="line-clamp-2 text-muted-foreground">
          {getValue() || "—"}
        </span>
      ),
    }),
    col.accessor("isActive", {
      header: t("status"),
      cell: ({ getValue }) =>
        getValue() ? (
          <Badge variant="secondary">{t("active")}</Badge>
        ) : (
          <Badge variant="outline">{t("inactive")}</Badge>
        ),
    }),
    ...(canEdit || canDelete
      ? [
          col.display({
            id: "actions",
            header: () => <span className="sr-only">{t("actions")}</span>,
            enableHiding: false,
            cell: ({ row }) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("actionsFor", { name: row.original.name })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canEdit && (
                    <DropdownMenuItem onClick={() => openSheet(row.original)}>
                      {t("edit")}
                    </DropdownMenuItem>
                  )}
                  {canDelete && (
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        remove.reset()
                        setDeleting(row.original)
                      }}
                    >
                      {t("delete")}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          }),
        ]
      : []),
  ] satisfies DataTableColumn<Department>[]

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
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: (
            <Can permission="departments:create">
              <Button onClick={() => openSheet(null)}>
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            </Can>
          ),
        }}
        toolbar={
          <>
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({ value, label: t(value) }))}
            />
            <Can permission="departments:create">
              <Button className="ml-auto" onClick={() => openSheet(null)}>
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            </Can>
          </>
        }
      />
      <DepartmentSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        department={editing}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={t("deleteTitle", { name: deleting?.name ?? "" })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </>
  )
}
