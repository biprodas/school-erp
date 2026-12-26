"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral } from "nuqs"

import { useDepartmentFindAll } from "~/api/generated/tenant-departments"
import type { Department } from "~/api/generated/model"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { Badge } from "~/components/ui/badge"

const STATUSES = ["active", "inactive"] as const

const col = columnHelper<Department>()

/** `/dashboard/staff/departments`: the school's departments (PRD 6.4). */
export function DepartmentsList() {
  const t = useTranslations("staff.departments")
  const tTable = useTranslations("dataTable")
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

  const columns = [
    col.accessor("name", { header: t("name"), enableHiding: false }),
    col.accessor("code", {
      header: t("code"),
      cell: ({ getValue }) => getValue() ?? "—",
    }),
    col.accessor("description", {
      header: t("details"),
      cell: ({ getValue }) => (
        <span className="line-clamp-2 text-muted-foreground">
          {getValue() ?? "—"}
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
  ] satisfies DataTableColumn<Department>[]

  return (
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
        <SelectFilter
          label={t("status")}
          allLabel={tTable("all")}
          value={status}
          onChange={(value) => list.setFilter("status", value)}
          options={STATUSES.map((value) => ({ value, label: t(value) }))}
        />
      }
    />
  )
}
