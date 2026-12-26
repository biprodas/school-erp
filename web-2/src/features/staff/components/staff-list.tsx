"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { Employee } from "~/api/generated/model"
import { useDepartmentFindAll } from "~/api/generated/tenant-departments"
import { useDesignationFindAll } from "~/api/generated/tenant-designations"
import { useEmployeeFindAll } from "~/api/generated/tenant-employees"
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
import { Button } from "~/components/ui/button"
import { Can } from "~/features/access/can"

import { EMPLOYEE_STATUSES } from "../schemas"
import { EmployeeSheet } from "./employee-sheet"
import { EmployeeStatusBadge, StaffAvatar } from "./staff-bits"

const col = columnHelper<Employee>()

/**
 * `/dashboard/staff`: the staff directory (PRD 6.5), searchable by name,
 * number or phone and filtered by designation, department and status in
 * the URL. A row opens the profile.
 */
export function StaffList() {
  const t = useTranslations("staff.directory")
  const tTable = useTranslations("dataTable")
  const router = useRouter()

  const list = useListParams({
    q: parseAsString,
    designation: parseAsString,
    department: parseAsString,
    status: parseAsStringLiteral(EMPLOYEE_STATUSES),
  })
  const { q, designation, department, status } = list.filters
  const query = useEmployeeFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(q && { q }),
      ...(designation && { designationId: designation }),
      ...(department && { departmentId: department }),
      ...(status && { status }),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const designations = useDesignationFindAll({ limit: 100 })
  const departments = useDepartmentFindAll({ limit: 100 })

  const [adding, setAdding] = useState(false)

  const columns = [
    col.accessor("fullName", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row }) => (
        <Link
          href={`/dashboard/staff/${row.original.id}`}
          className="flex items-center gap-3 font-medium hover:underline"
        >
          <StaffAvatar employee={row.original} />
          <span className="flex flex-col">
            <span>{row.original.fullName}</span>
            {row.original.nameBn && (
              <span
                lang="bn"
                className="text-sm font-normal text-muted-foreground"
              >
                {row.original.nameBn}
              </span>
            )}
          </span>
        </Link>
      ),
    }),
    col.accessor("employeeNumber", { header: t("number") }),
    col.accessor((row) => row.designation?.title ?? null, {
      id: "designation",
      header: t("designation"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor((row) => row.department?.name ?? null, {
      id: "department",
      header: t("department"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor("phone", {
      header: t("phone"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <EmployeeStatusBadge status={getValue()} />,
    }),
    col.accessor("userId", {
      header: t("signIn"),
      cell: ({ getValue }) =>
        getValue() ? (
          t("canSignIn")
        ) : (
          <span className="text-muted-foreground">{t("noSignIn")}</span>
        ),
    }),
  ] satisfies DataTableColumn<Employee>[]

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
            <Can permission="employees:create">
              <Button onClick={() => setAdding(true)}>
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            </Can>
          ),
        }}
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
              label={t("designation")}
              allLabel={tTable("all")}
              value={designation}
              onChange={(value) => list.setFilter("designation", value)}
              options={(designations.data?.items ?? []).map((d) => ({
                value: d.id,
                label: d.title,
              }))}
            />
            <SelectFilter
              label={t("department")}
              allLabel={tTable("all")}
              value={department}
              onChange={(value) => list.setFilter("department", value)}
              options={(departments.data?.items ?? []).map((d) => ({
                value: d.id,
                label: d.name,
              }))}
            />
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={EMPLOYEE_STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <Can permission="employees:create">
              <Button className="ml-auto" onClick={() => setAdding(true)}>
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            </Can>
          </>
        }
      />
      <EmployeeSheet
        open={adding}
        onOpenChange={setAdding}
        employee={null}
        onCreated={(employee) => router.push(`/dashboard/staff/${employee.id}`)}
      />
    </>
  )
}
