"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { DirectoryEntryDto } from "~/api/generated/model"
import { useOrganizationFindAll } from "~/api/generated/platform-organizations"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import {
  SearchFilter,
  SelectFilter,
} from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { Button } from "~/components/ui/button"

import { usePlatformCan } from "../../access/platform-access"
import { useConsoleFormat } from "../../use-console-format"
import { PLAN_CODES } from "../schemas"
import { CreateSchoolSheet } from "./school-sheets"
import { SCHOOL_STATUSES, SchoolStatus } from "./school-status"

const col = columnHelper<DirectoryEntryDto>()

/**
 * `/schools` (PRD 6.1): every school, newest first, with its plan, how far
 * its trial runs and how many students it has.
 */
export function SchoolsList() {
  const t = useTranslations("admin.schools")
  const tPlans = useTranslations("admin.plans.names")
  const tTable = useTranslations("dataTable")
  const f = useConsoleFormat()
  const canManage = usePlatformCan()("organizations:manage")
  const [now] = useState(() => Date.now())
  const [creating, setCreating] = useState(false)
  const list = useListParams({
    q: parseAsString,
    status: parseAsStringLiteral(SCHOOL_STATUSES),
    plan: parseAsStringLiteral(PLAN_CODES),
  })
  const { q, status, plan } = list.filters
  const query = useOrganizationFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(q && { q }),
      ...(status && { status }),
      ...(plan && { plan }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const columns = [
    col.accessor("name", {
      header: t("school"),
      enableHiding: false,
      cell: ({ row: { original: school } }) => (
        <span className="flex max-w-sm min-w-0 flex-col whitespace-normal">
          <Link
            href={`/schools/${school.id}`}
            className="font-medium break-words underline-offset-4 hover:underline"
          >
            {school.name}
          </Link>
          <span className="text-sm break-all text-muted-foreground">
            {school.slug}
          </span>
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <SchoolStatus status={getValue()} />,
    }),
    col.accessor("plan", {
      header: t("plan"),
      cell: ({ getValue }) => getValue()?.name ?? tPlans("free"),
    }),
    col.accessor("trialEndsAt", {
      header: t("trialEnd"),
      cell: ({ row: { original: school } }) => {
        if (school.status !== "trial" || !school.trialEndsAt) return t("none")
        const date = f.date(school.trialEndsAt)
        return new Date(school.trialEndsAt).getTime() < now
          ? t("trialEnded", { date })
          : date
      },
    }),
    col.accessor("activeStudentCount", {
      header: t("students"),
      cell: ({ getValue }) => f.number(getValue()),
    }),
    col.accessor("district", {
      header: t("district"),
      cell: ({ getValue }) => getValue() ?? t("none"),
    }),
    col.accessor("createdAt", {
      header: t("created"),
      cell: ({ getValue }) => f.date(getValue()),
    }),
  ]

  return (
    <>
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
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={SCHOOL_STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <SelectFilter
              label={t("plan")}
              allLabel={tTable("all")}
              value={plan}
              onChange={(value) => list.setFilter("plan", value)}
              options={PLAN_CODES.map((value) => ({
                value,
                label: tPlans(value),
              }))}
            />
            {canManage && (
              <Button className="sm:ml-auto" onClick={() => setCreating(true)}>
                <PlusIcon data-icon="inline-start" />
                {t("createSheet.title")}
              </Button>
            )}
          </>
        }
      />
      {canManage && (
        <CreateSchoolSheet open={creating} onOpenChange={setCreating} />
      )}
    </>
  )
}
