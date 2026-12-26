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

import type { Subject } from "~/api/generated/model"
import {
  subjectRemove,
  useSubjectFindAll,
} from "~/api/generated/tenant-subjects"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { StatusBadge } from "~/components/status-badge"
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
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { SUBJECT_TYPES } from "../schemas"
import { SubjectSheet } from "./subject-sheet"

const STATUSES = ["active", "inactive"] as const

const col = columnHelper<Subject>()

/** `/dashboard/academics/subjects`: the school's subjects (PRD 6.4). */
export function SubjectsList() {
  const t = useTranslations("academics.subjects")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const canEdit = allows(permissions, { permission: "subjects:update" })
  const canDelete = allows(permissions, { permission: "subjects:delete" })
  const queryClient = useQueryClient()

  const list = useListParams({
    type: parseAsStringLiteral(SUBJECT_TYPES),
    status: parseAsStringLiteral(STATUSES),
  })
  const { type, status } = list.filters
  const query = useSubjectFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(type && { type }),
      ...(status && { isActive: status === "active" }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const [sheet, setSheet] = useState<{
    open: boolean
    subject: Subject | null
  }>({ open: false, subject: null })
  const [deleting, setDeleting] = useState<Subject | null>(null)
  const remove = useMutation({
    mutationFn: (subject: Subject) => subjectRemove(subject.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/subjects")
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
    col.accessor("type", {
      header: t("type"),
      cell: ({ getValue }) =>
        t(`types.${getValue() as (typeof SUBJECT_TYPES)[number]}`),
    }),
    col.accessor("isActive", {
      header: t("status"),
      cell: ({ getValue }) => (
        <StatusBadge status={getValue() ? "active" : "inactive"} />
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
                    <DropdownMenuItem
                      onClick={() =>
                        setSheet({ open: true, subject: row.original })
                      }
                    >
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
  ] satisfies DataTableColumn<Subject>[]

  const addButton = (
    <Can permission="subjects:create">
      <Button onClick={() => setSheet({ open: true, subject: null })}>
        <PlusIcon data-icon="inline-start" />
        {t("add")}
      </Button>
    </Can>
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
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: addButton,
        }}
        toolbar={
          <>
            <SelectFilter
              label={t("type")}
              allLabel={tTable("all")}
              value={type}
              onChange={(value) => list.setFilter("type", value)}
              options={SUBJECT_TYPES.map((value) => ({
                value,
                label: t(`types.${value}`),
              }))}
            />
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({
                value,
                label: t(value),
              }))}
            />
            <div className="ml-auto">{addButton}</div>
          </>
        }
      />
      <SubjectSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        subject={sheet.subject}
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
        error={
          remove.error
            ? isApiError(remove.error) && remove.error.code === "SUBJECT_IN_USE"
              ? t("inUse")
              : ta(apiErrorMessage(remove.error))
            : null
        }
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </>
  )
}
