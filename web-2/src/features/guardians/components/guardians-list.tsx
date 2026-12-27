"use client"

import { keepPreviousData } from "@tanstack/react-query"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString } from "nuqs"

import type { Guardian } from "~/api/generated/model"
import { useGuardianFindAll } from "~/api/generated/tenant-guardians"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SearchFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"

const col = columnHelper<Guardian>()

/**
 * `/app/guardians`: the guardians of the school (PRD 6.6), searched by
 * name or phone. A teacher with assigned scope sees the guardians of
 * their sections' students. Guardians are added with a student (admit
 * form, profile).
 */
export function GuardiansList() {
  const t = useTranslations("guardians.list")

  const list = useListParams({ q: parseAsString })
  const { q } = list.filters
  const query = useGuardianFindAll(
    { page: list.page, limit: list.pageSize, ...(q && { q }) },
    { query: { placeholderData: keepPreviousData } }
  )

  const columns = [
    col.accessor("name", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row }) => (
        <Link
          href={`/app/guardians/${row.original.id}`}
          className="flex flex-col font-medium hover:underline"
        >
          <span>{row.original.name}</span>
          {row.original.nameBn && (
            <span
              lang="bn"
              className="text-sm font-normal text-muted-foreground"
            >
              {row.original.nameBn}
            </span>
          )}
        </Link>
      ),
    }),
    col.accessor("phone", {
      header: t("phone"),
      cell: ({ getValue }) => {
        const phone = getValue()
        return phone ? (
          <a href={`tel:${phone}`} className="hover:underline">
            {phone}
          </a>
        ) : (
          "—"
        )
      },
    }),
    col.accessor("email", {
      header: t("email"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor("occupation", {
      header: t("occupation"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor((row) => !!row.userId, {
      id: "portal",
      header: t("portal"),
      cell: ({ getValue }) => (getValue() ? t("portalYes") : t("portalNo")),
    }),
  ] satisfies DataTableColumn<Guardian>[]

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
      empty={{
        title: t("emptyTitle"),
        description: t("emptyDescription"),
      }}
      toolbar={
        <SearchFilter
          label={t("search")}
          placeholder={t("searchPlaceholder")}
          value={q}
          onChange={(value) => list.setFilter("q", value, { replace: true })}
        />
      }
    />
  )
}
