"use client"

import { keepPreviousData, useMutation } from "@tanstack/react-query"
import { DownloadIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"

import {
  ExportStudentsDtoFormat,
  StudentGender,
  type StudentListItemDto,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  studentExport,
  useStudentFindAll,
} from "~/api/generated/tenant-students"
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
import { Button, buttonVariants } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { trackJob } from "~/features/jobs/jobs"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { STUDENT_STATUSES, StudentStatusBadge } from "./student-bits"

const GENDERS = Object.values(StudentGender)
const col = columnHelper<StudentListItemDto>()

/**
 * `/app/students`: the student directory (PRD 6.6). Search by name, ID
 * or a guardian's phone; filter by session, class, section, status and
 * gender in the URL. Each row shows the class, section and roll in the
 * filtered session (else the current one) and the primary guardian to
 * call. The filtered list exports as Excel or PDF in the background.
 */
export function StudentsList() {
  const t = useTranslations("students.directory")
  const tTable = useTranslations("dataTable")
  const ts = useTranslations("students.statuses")
  const tg = useTranslations("students.genders")
  const ta = useTranslations("apiErrors")

  const list = useListParams({
    q: parseAsString,
    session: parseAsString,
    class: parseAsString,
    section: parseAsString,
    status: parseAsStringLiteral(STUDENT_STATUSES),
    gender: parseAsStringLiteral(GENDERS),
  })
  const { q, session, status, gender } = list.filters
  const classId = list.filters.class
  const sectionId = list.filters.section
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  // Sections are per session: offer the chosen one's, else the current one's.
  const optionsYear = session ?? current.data?.id ?? null

  const filters = {
    ...(q && { q }),
    ...(session && { academicYearId: session }),
    ...(classId && { classId }),
    ...(sectionId && { sectionId }),
    ...(status && { status }),
    ...(gender && { gender }),
  }
  const query = useStudentFindAll(
    { page: list.page, limit: list.pageSize, ...filters },
    { query: { placeholderData: keepPreviousData } }
  )

  const exporter = useMutation({
    mutationFn: (format: ExportStudentsDtoFormat) =>
      studentExport({ ...filters, format }),
    onSuccess: (job, format) => {
      trackJob({ id: job.id, label: t(`exportLabel.${format}`) })
      toast.add({ title: t("exportStarted"), type: "success", timeout: 4000 })
    },
    onError: (error) =>
      toast.add({
        title: ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })

  const columns = [
    col.accessor("fullName", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row }) => (
        <Link
          href={`/app/students/${row.original.id}`}
          className="flex flex-col font-medium hover:underline"
        >
          <span>{row.original.fullName}</span>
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
    col.accessor("admissionNumber", { header: t("studentId") }),
    col.accessor((row) => row.placement, {
      id: "placement",
      header: t("classSection"),
      cell: ({ getValue }) => {
        const placement = getValue()
        return placement
          ? t("classSectionValue", {
              className: placement.className,
              section: placement.sectionName,
            })
          : "—"
      },
    }),
    col.accessor((row) => row.placement?.rollNo ?? null, {
      id: "roll",
      header: t("roll"),
      cell: ({ getValue }) => getValue() || "—",
    }),
    col.accessor((row) => row.primaryGuardian, {
      id: "guardian",
      header: t("guardian"),
      cell: ({ getValue }) => {
        const guardian = getValue()
        if (!guardian) return "—"
        return (
          <span className="flex flex-col">
            <span>{guardian.name}</span>
            {guardian.phone && (
              <a
                href={`tel:${guardian.phone}`}
                className="text-sm text-muted-foreground hover:underline"
              >
                {guardian.phone}
              </a>
            )}
          </span>
        )
      },
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <StudentStatusBadge status={getValue()} />,
    }),
  ] satisfies DataTableColumn<StudentListItemDto>[]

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
        action: (
          <Can permission="students:create">
            <Link href="/app/students/new" className={buttonVariants()}>
              <PlusIcon data-icon="inline-start" />
              {t("admit")}
            </Link>
          </Can>
        ),
      }}
      toolbar={
        <>
          <SearchFilter
            label={t("search")}
            placeholder={t("searchPlaceholder")}
            value={q}
            onChange={(value) => list.setFilter("q", value, { replace: true })}
          />
          <SessionPicker
            className="w-full sm:w-40"
            label={t("session")}
            value={session}
            onChange={(id) => {
              list.setFilter("session", id)
              list.setFilter("section", null)
            }}
          />
          <ClassPicker
            className="w-full sm:w-40"
            label={t("class")}
            value={classId}
            onChange={(id) => {
              list.setFilter("class", id)
              list.setFilter("section", null)
            }}
          />
          <SectionPicker
            className="w-full sm:w-40"
            label={t("section")}
            academicYearId={optionsYear}
            classId={classId}
            value={sectionId}
            onChange={(id) => list.setFilter("section", id)}
          />
          <SelectFilter
            label={t("status")}
            allLabel={tTable("all")}
            value={status}
            onChange={(value) => list.setFilter("status", value)}
            options={STUDENT_STATUSES.map((value) => ({
              value,
              label: ts(value),
            }))}
          />
          <SelectFilter
            label={t("gender")}
            allLabel={tTable("all")}
            value={gender}
            onChange={(value) => list.setFilter("gender", value)}
            options={GENDERS.map((value) => ({ value, label: tg(value) }))}
          />
          <div className="flex gap-2 sm:ml-auto">
            <Can permission="students:export">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="outline" disabled={exporter.isPending} />
                  }
                >
                  <DownloadIcon data-icon="inline-start" />
                  {t("export")}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {Object.values(ExportStudentsDtoFormat).map((format) => (
                    <DropdownMenuItem
                      key={format}
                      onClick={() => exporter.mutate(format)}
                    >
                      {t(`exportAs.${format}`)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </Can>
            <Can permission="students:create">
              <Link href="/app/students/new" className={buttonVariants()}>
                <PlusIcon data-icon="inline-start" />
                {t("admit")}
              </Link>
            </Can>
          </div>
        </>
      }
    />
  )
}
