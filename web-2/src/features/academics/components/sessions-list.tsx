"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { AcademicYear } from "~/api/generated/model"
import {
  academicYearRemove,
  academicYearUpdate,
  useAcademicYearFindAll,
} from "~/api/generated/tenant-academic-years"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { useListParams } from "~/components/data-table/use-list-params"
import { StatusBadge } from "~/components/status-badge"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { RolloverSheet } from "./rollover-sheet"
import { SessionSheet } from "./session-sheet"

const col = columnHelper<AcademicYear>()

/** `/dashboard/academics/sessions`: the school's sessions (PRD 6.4). */
export function SessionsList() {
  const t = useTranslations("academics.sessions")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()

  const list = useListParams()
  const query = useAcademicYearFindAll(
    { page: list.page, limit: list.pageSize },
    { query: { placeholderData: keepPreviousData } }
  )

  const [sheet, setSheet] = useState<{
    open: boolean
    session: AcademicYear | null
  }>({ open: false, session: null })
  const [rollover, setRollover] = useState<AcademicYear | null>(null)
  const [makeCurrent, setMakeCurrent] = useState<AcademicYear | null>(null)
  const [deleting, setDeleting] = useState<AcademicYear | null>(null)

  const refresh = () => invalidateApi(queryClient, "/api/academic-years")
  const current = useMutation({
    mutationFn: (session: AcademicYear) =>
      academicYearUpdate(session.id, { isCurrent: true }),
    onSuccess: async (session) => {
      await refresh()
      toast.add({
        title: t("nowCurrent", { name: session.name }),
        type: "success",
        timeout: 4000,
      })
      setMakeCurrent(null)
    },
  })
  const remove = useMutation({
    mutationFn: (session: AcademicYear) => academicYearRemove(session.id),
    onSuccess: async () => {
      await refresh()
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })
  const errorText = (error: unknown) =>
    isApiError(error) && error.code === "SESSION_IS_CURRENT"
      ? t("deleteCurrent")
      : ta(apiErrorMessage(error))

  const actions = (session: AcademicYear) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("actionsFor", { name: session.name })}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {can("academic_years:update") && (
          <DropdownMenuItem onClick={() => setSheet({ open: true, session })}>
            {t("edit")}
          </DropdownMenuItem>
        )}
        {can("academic_years:update") && !session.isCurrent && (
          <DropdownMenuItem
            onClick={() => {
              current.reset()
              setMakeCurrent(session)
            }}
          >
            {t("makeCurrentAction")}
          </DropdownMenuItem>
        )}
        {can("academic_years:rollover") && (
          <DropdownMenuItem onClick={() => setRollover(session)}>
            {t("copyInto")}
          </DropdownMenuItem>
        )}
        {can("academic_years:delete") && !session.isCurrent && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                remove.reset()
                setDeleting(session)
              }}
            >
              {t("delete")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const anyAction =
    can("academic_years:update") ||
    can("academic_years:rollover") ||
    can("academic_years:delete")

  const columns = [
    col.accessor("name", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row }) => (
        <span className="flex flex-wrap items-center gap-2">
          <Link
            href={`/dashboard/academics/sessions/${row.original.id}`}
            className="font-medium hover:underline"
          >
            {row.original.name}
          </Link>
          {row.original.isCurrent && <Badge>{t("current")}</Badge>}
        </span>
      ),
    }),
    col.display({
      id: "dates",
      header: t("dates"),
      cell: ({ row }) =>
        row.original.startDate && row.original.endDate
          ? t("dateRange", {
              from: f.date(row.original.startDate),
              to: f.date(row.original.endDate),
            })
          : "—",
    }),
    col.accessor("isActive", {
      header: t("status"),
      cell: ({ getValue }) => (
        <StatusBadge status={getValue() ? "active" : "inactive"} />
      ),
    }),
    ...(anyAction
      ? [
          col.display({
            id: "actions",
            header: () => <span className="sr-only">{t("actions")}</span>,
            enableHiding: false,
            cell: ({ row }) => actions(row.original),
          }),
        ]
      : []),
  ] satisfies DataTableColumn<AcademicYear>[]

  const addButton = (
    <Can permission="academic_years:create">
      <Button onClick={() => setSheet({ open: true, session: null })}>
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
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: addButton,
        }}
        toolbar={<div className="ml-auto">{addButton}</div>}
      />
      <SessionSheet
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        session={sheet.session}
      />
      <RolloverSheet
        open={rollover !== null}
        onOpenChange={(open) => {
          if (!open) setRollover(null)
        }}
        target={rollover}
      />
      <ConfirmDialog
        open={makeCurrent !== null}
        onOpenChange={(open) => {
          if (!open) setMakeCurrent(null)
        }}
        destructive={false}
        title={t("makeCurrentTitle", { name: makeCurrent?.name ?? "" })}
        description={t("makeCurrentDescription")}
        confirmLabel={t("makeCurrentAction")}
        pending={current.isPending}
        error={current.error ? errorText(current.error) : null}
        onConfirm={() => {
          if (makeCurrent) current.mutate(makeCurrent)
        }}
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
        error={remove.error ? errorText(remove.error) : null}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </>
  )
}
