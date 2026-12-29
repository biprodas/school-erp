"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { Exam } from "~/api/generated/model"
import {
  useAcademicYearFindCurrent,
  useAcademicYearFindOne,
} from "~/api/generated/tenant-academic-years"
import { examRemove, useExamFindAll } from "~/api/generated/tenant-exams"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { StatusBadge } from "~/components/status-badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { SessionPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { useExamDates } from "../use-exam-dates"
import { ExamSheet } from "./exam-sheet"
import { ExamTypesSheet } from "./exam-types-sheet"

const EXAM_STATUSES = ["draft", "open"] as const

const col = columnHelper<Exam>()

/**
 * `/app/exams` (PRD 6.9 exam setup): a session's exams with their type,
 * term, dates and weight. Adding one opens it, to choose its classes.
 * The exam types are kept from here too.
 */
export function ExamsList() {
  const t = useTranslations("exams.list")
  const ts = useTranslations("status")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const examDates = useExamDates()
  const router = useRouter()
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const mayRead = can("exams:read")

  const list = useListParams({
    session: parseAsString,
    status: parseAsStringLiteral(EXAM_STATUSES),
  })
  const { session: sessionParam, status } = list.filters
  const current = useAcademicYearFindCurrent({
    query: { retry: false, enabled: mayRead && !sessionParam },
  })
  const chosen = useAcademicYearFindOne(sessionParam ?? "", {
    query: { retry: false, enabled: mayRead && !!sessionParam },
  })
  const session = sessionParam ? chosen.data : current.data
  const yearId = sessionParam ?? current.data?.id ?? null
  const noCurrent =
    !sessionParam &&
    isApiError(current.error) &&
    current.error.code === "NO_CURRENT_SESSION"

  const query = useExamFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      academicYearId: yearId ?? undefined,
      ...(status && { status }),
    },
    {
      query: {
        enabled: mayRead && !!yearId,
        placeholderData: keepPreviousData,
      },
    }
  )

  const [sheet, setSheet] = useState<{ open: boolean; exam: Exam | null }>({
    open: false,
    exam: null,
  })
  const [typesOpen, setTypesOpen] = useState(false)
  const [deleting, setDeleting] = useState<Exam | null>(null)
  const remove = useMutation({
    mutationFn: (exam: Exam) => examRemove(exam.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/exams")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })

  if (!mayRead) return <NoAccess />

  const sessionPicker = (
    <SessionPicker
      className="w-full sm:w-56"
      label={t("session")}
      value={yearId}
      onChange={(id) => list.setFilter("session", id)}
    />
  )

  if (noCurrent) {
    return (
      <div className="flex flex-col gap-4">
        {sessionPicker}
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noSessionTitle")}</EmptyTitle>
            <EmptyDescription>{t("noSessionDescription")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link
              href="/app/academics/sessions"
              className={buttonVariants({ variant: "outline" })}
            >
              {t("goToSessions")}
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  const mayEdit = can("exams:update")
  const mayDelete = can("exams:delete")
  const columns = [
    col.accessor("name", {
      header: t("name"),
      enableHiding: false,
      cell: ({ row }) => (
        <Link
          href={`/app/exams/${row.original.id}`}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
      ),
    }),
    col.accessor((row) => row.examType?.name ?? "–", {
      id: "type",
      header: t("type"),
    }),
    col.accessor((row) => row.term?.name ?? "–", {
      id: "term",
      header: t("term"),
    }),
    col.accessor((row) => examDates(row) ?? "–", {
      id: "dates",
      header: t("dates"),
    }),
    col.accessor("weight", {
      header: t("weight"),
      cell: ({ getValue }) => (
        <span className="tabular-nums">{f.percent(getValue())}</span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <StatusBadge status={getValue()} />,
    }),
    ...(mayEdit || mayDelete
      ? [
          col.display({
            id: "actions",
            header: () => <span className="sr-only">{t("actions")}</span>,
            enableHiding: false,
            cell: ({ row: { original: exam } }) => (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("actionsFor", { name: exam.name })}
                    />
                  }
                >
                  <MoreHorizontalIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {mayEdit && (
                    <DropdownMenuItem
                      onClick={() => setSheet({ open: true, exam })}
                    >
                      {t("edit")}
                    </DropdownMenuItem>
                  )}
                  {mayDelete && (
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        remove.reset()
                        setDeleting(exam)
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
  ] satisfies DataTableColumn<Exam>[]

  const addButton =
    can("exams:create") && session ? (
      <Button onClick={() => setSheet({ open: true, exam: null })}>
        <PlusIcon data-icon="inline-start" />
        {t("add")}
      </Button>
    ) : null

  return (
    <>
      <DataTable
        caption={t("caption")}
        columns={columns}
        data={query.data}
        getRowId={(row) => row.id}
        paging={list}
        isPending={query.isPending && !current.error}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error ?? (sessionParam ? null : current.error)}
        onRetry={() => void (yearId ? query.refetch() : current.refetch())}
        filtered={status !== null}
        onClearFilters={() => list.setFilter("status", null)}
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: addButton,
        }}
        toolbar={
          <>
            {sessionPicker}
            <SelectFilter
              label={t("status")}
              allLabel={t("anyStatus")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={EXAM_STATUSES.map((value) => ({
                value,
                label: ts(value),
              }))}
            />
            <div className="ml-auto flex flex-wrap gap-2 self-end">
              <Button variant="outline" onClick={() => setTypesOpen(true)}>
                {t("examTypes")}
              </Button>
              {addButton}
            </div>
          </>
        }
      />
      {session && (
        <ExamSheet
          open={sheet.open}
          onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
          session={session}
          exam={sheet.exam}
          onCreated={(exam) => router.push(`/app/exams/${exam.id}`)}
        />
      )}
      <ExamTypesSheet open={typesOpen} onOpenChange={setTypesOpen} />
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
            ? isApiError(remove.error) && remove.error.code === "EXAM_HAS_MARKS"
              ? t("hasMarks")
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
