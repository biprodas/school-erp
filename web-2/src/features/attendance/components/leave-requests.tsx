"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { PaperclipIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import {
  StudentLeaveFindAllStatus as LeaveStatus,
  type StudentLeaveRequest,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import { useEnrollmentFindAll } from "~/api/generated/tenant-enrollments"
import {
  studentLeaveApprove,
  studentLeaveAttach,
  studentLeaveAttachment,
  studentLeaveCancel,
  studentLeaveCreate,
  studentLeaveReject,
  useStudentLeaveFindAll,
} from "~/api/generated/tenant-student-leave"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { SectionPicker, StudentPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { leaveSchema, type LeaveForm } from "../schemas"

const STATUSES = Object.values(LeaveStatus)
const DAY_MS = 24 * 60 * 60 * 1000
const col = columnHelper<StudentLeaveRequest>()

/** Inclusive number of days in a `YYYY-MM-DD` range. */
export const leaveDays = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1

const BADGE: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "outline",
  approved: "default",
  rejected: "destructive",
  cancelled: "secondary",
}

/**
 * `/app/attendance/leaves` (PRD 6.7): students' leave requests, from
 * guardians in the portal or entered by staff. Pending ones come first;
 * the class teacher (or a school-wide role) approves, which puts Leave in
 * registers already taken for those days, or rejects with a reason.
 */
export function LeaveRequests() {
  const t = useTranslations("attendance.leaves")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()

  const list = useListParams({
    status: parseAsStringLiteral(STATUSES),
    section: parseAsString,
    student: parseAsString,
  })
  const { status, section, student } = list.filters
  const session =
    useAcademicYearFindCurrent({ query: { retry: false } }).data?.id ?? null
  const query = useStudentLeaveFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(status && { status }),
      ...(section && { sectionId: section }),
      ...(student && { studentId: student }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const [adding, setAdding] = useState(false)
  const [rejecting, setRejecting] = useState<StudentLeaveRequest | null>(null)
  const [approving, setApproving] = useState<StudentLeaveRequest | null>(null)
  const [cancelling, setCancelling] = useState<StudentLeaveRequest | null>(null)

  const errorText = (error: unknown) => {
    if (isApiError(error)) {
      if (error.code === "NOT_CLASS_TEACHER") return t("errors.notClassTeacher")
      if (error.code === "LEAVE_NOT_PENDING") return t("errors.notPending")
      if (error.code === "LEAVE_OVERLAPS") return t("errors.overlaps")
    }
    return ta(apiErrorMessage(error))
  }
  const refresh = () => invalidateApi(queryClient, "/api/student-leaves")

  const approve = useMutation({
    mutationFn: (id: string) => studentLeaveApprove(id, {}),
    onSuccess: async (leave) => {
      await refresh()
      setApproving(null)
      toast.add({
        title: t("approved"),
        description:
          leave.registersUpdated > 0
            ? t("registersUpdated", { count: leave.registersUpdated })
            : undefined,
        type: "success",
        timeout: 5000,
      })
    },
  })
  const reject = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      studentLeaveReject(id, { note }),
    onSuccess: async () => {
      await refresh()
      setRejecting(null)
      toast.add({ title: t("rejected"), type: "success", timeout: 4000 })
    },
  })
  const cancel = useMutation({
    mutationFn: (id: string) => studentLeaveCancel(id),
    onSuccess: async () => {
      await refresh()
      setCancelling(null)
      toast.add({ title: t("cancelled"), type: "success", timeout: 4000 })
    },
  })
  const download = useMutation({
    mutationFn: (id: string) => studentLeaveAttachment(id),
    onSuccess: (link) => window.open(link.url, "_blank", "noopener"),
    onError: (error) =>
      toast.add({ title: errorText(error), type: "error", timeout: 6000 }),
  })

  const mayDecide = can(permissions, "student_leaves:approve")
  const mayCreate = can(permissions, "student_leaves:create")
  const nameOf = (row: StudentLeaveRequest) => row.student?.fullName ?? "–"

  const columns = [
    col.accessor((row) => row.student?.fullName ?? "", {
      id: "student",
      header: t("student"),
      enableHiding: false,
      cell: ({ row }) => {
        const enrollment = row.original.enrollment
        return (
          <Link
            href={`/app/students/${row.original.studentId}`}
            className="flex flex-col hover:underline"
          >
            <span className="font-medium">{nameOf(row.original)}</span>
            {enrollment && (
              <span className="text-sm text-muted-foreground">
                {t("placement", {
                  className: enrollment.section?.schoolClass?.name ?? "",
                  section: enrollment.section?.name ?? "",
                })}
              </span>
            )}
          </Link>
        )
      },
    }),
    col.accessor("fromDate", {
      header: t("days"),
      cell: ({ row }) => {
        const { fromDate, toDate } = row.original
        return (
          <span className="flex flex-col">
            <span>
              {fromDate === toDate
                ? f.date(fromDate)
                : t("range", { from: f.date(fromDate), to: f.date(toDate) })}
            </span>
            <span className="text-sm text-muted-foreground">
              {t("dayCount", { count: leaveDays(fromDate, toDate) })}
            </span>
          </span>
        )
      },
    }),
    col.accessor("reason", {
      header: t("reason"),
      cell: ({ row }) => (
        <span className="flex max-w-xs flex-col gap-1">
          <span className="line-clamp-3">{row.original.reason}</span>
          {row.original.attachmentFileId && (
            <Button
              variant="link"
              size="sm"
              className="h-auto self-start p-0"
              disabled={download.isPending}
              onClick={() => download.mutate(row.original.id)}
            >
              <PaperclipIcon data-icon="inline-start" />
              {t("attachment")}
            </Button>
          )}
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ row }) => (
        <span className="flex flex-col gap-1">
          <Badge variant={BADGE[row.original.status]} className="self-start">
            {t(`statuses.${row.original.status}`)}
          </Badge>
          {row.original.decisionNote && (
            <span className="text-sm text-muted-foreground">
              {row.original.decisionNote}
            </span>
          )}
        </span>
      ),
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">{t("actions")}</span>,
      cell: ({ row }) =>
        row.original.status === "pending" && (
          <span className="flex flex-wrap justify-end gap-1">
            {mayDecide && (
              <>
                <Button
                  size="sm"
                  aria-label={t("approveOf", { name: nameOf(row.original) })}
                  onClick={() => {
                    approve.reset()
                    setApproving(row.original)
                  }}
                >
                  {t("approve")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={t("rejectOf", { name: nameOf(row.original) })}
                  onClick={() => {
                    reject.reset()
                    setRejecting(row.original)
                  }}
                >
                  {t("reject")}
                </Button>
              </>
            )}
            {mayCreate && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t("cancelOf", { name: nameOf(row.original) })}
                onClick={() => {
                  cancel.reset()
                  setCancelling(row.original)
                }}
              >
                {t("cancel")}
              </Button>
            )}
          </span>
        ),
    }),
  ] satisfies DataTableColumn<StudentLeaveRequest>[]

  const add = (
    <Can permission="student_leaves:create">
      <Button onClick={() => setAdding(true)}>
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
          action: add,
        }}
        toolbar={
          <>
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
            <SectionPicker
              academicYearId={session}
              className="w-full sm:w-48"
              label={t("section")}
              value={section}
              onChange={(id) => list.setFilter("section", id)}
              clearable
            />
            <StudentPicker
              className="w-full sm:w-56"
              label={t("student")}
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
            <div className="sm:ml-auto">{add}</div>
          </>
        }
      />
      <NewLeaveSheet open={adding} onOpenChange={setAdding} />
      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => !open && setApproving(null)}
        title={t("approveTitle", { name: approving ? nameOf(approving) : "" })}
        description={t("approveDescription")}
        confirmLabel={t("approve")}
        destructive={false}
        pending={approve.isPending}
        error={approve.error ? errorText(approve.error) : null}
        onConfirm={() => {
          if (approving) approve.mutate(approving.id)
        }}
      />
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={t("rejectTitle", { name: rejecting ? nameOf(rejecting) : "" })}
        description={t("rejectDescription")}
        confirmLabel={t("reject")}
        reason={{ label: t("rejectReason") }}
        pending={reject.isPending}
        error={reject.error ? errorText(reject.error) : null}
        onConfirm={(note) => {
          if (rejecting) reject.mutate({ id: rejecting.id, note })
        }}
      />
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(open) => !open && setCancelling(null)}
        title={t("cancelTitle", {
          name: cancelling ? nameOf(cancelling) : "",
        })}
        description={t("cancelDescription")}
        confirmLabel={t("cancel")}
        pending={cancel.isPending}
        error={cancel.error ? errorText(cancel.error) : null}
        onConfirm={() => {
          if (cancelling) cancel.mutate(cancelling.id)
        }}
      />
    </>
  )
}

const EMPTY: LeaveForm = {
  studentId: "",
  enrollmentId: "",
  fromDate: "",
  toDate: "",
  reason: "",
}

/**
 * A request entered for a guardian (who would otherwise apply in the
 * portal): the student's current class is looked up from the student,
 * and a doctor's note can be attached.
 */
function NewLeaveSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("attendance.leaves")
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)

  const sheet = useMutationForm({
    schema: leaveSchema,
    defaultValues: EMPTY,
    messages: {
      LEAVE_OVERLAPS: t("errors.overlaps"),
      ENROLLMENT_NOT_ACTIVE: t("errors.notEnrolled"),
      DATE_OUTSIDE_SESSION: t("errors.outsideSession"),
      INVALID_DATE_RANGE: t("errors.endBeforeStart"),
    },
    submit: async (form) => {
      const leave = await studentLeaveCreate({
        enrollmentId: form.enrollmentId,
        fromDate: form.fromDate,
        ...(form.toDate && { toDate: form.toDate }),
        reason: form.reason,
      })
      if (file) await studentLeaveAttach(leave.id, { file })
      return leave
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/student-leaves")
      toast.add({ title: t("added"), type: "success", timeout: 4000 })
      close(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  /** Closing forgets the chosen file. */
  const close = (next: boolean) => {
    if (!next) setFile(null)
    onOpenChange(next)
  }

  const { register, control, watch, setValue } = sheet.form
  const studentId = watch("studentId")
  const enrollments = useEnrollmentFindAll(
    { studentId, status: "active", limit: 5 },
    { query: { enabled: !!studentId } }
  )
  const current = enrollments.data?.items[0] ?? null
  const currentId = current?.id ?? ""
  useEffect(() => {
    setValue("enrollmentId", currentId)
  }, [currentId, setValue])
  const noClass = !!studentId && enrollments.isSuccess && !current

  return (
    <FormSheet
      open={open}
      onOpenChange={close}
      title={t("add")}
      description={t("addDescription")}
      form={sheet}
      submitLabel={t("addSubmit")}
    >
      <Controller
        control={control}
        name="studentId"
        render={({ field }) => (
          <StudentPicker
            label={t("student")}
            value={field.value || null}
            onChange={(id) => field.onChange(id ?? "")}
            error={sheet.errorOf("studentId")}
            required
          />
        )}
      />
      {current && (
        <p className="text-sm text-muted-foreground">
          {t("placement", {
            className: current.schoolClass?.name ?? "",
            section: current.section?.name ?? "",
          })}
        </p>
      )}
      {noClass && (
        <p role="alert" className="text-sm text-destructive">
          {t("errors.notEnrolled")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="leave-from"
          label={t("from")}
          error={sheet.errorOf("fromDate")}
        >
          <Input
            id="leave-from"
            type="date"
            {...register("fromDate")}
            {...ariaFor("leave-from", sheet.errorOf("fromDate"))}
          />
        </FormField>
        <FormField
          id="leave-to"
          label={t("toOptional")}
          error={sheet.errorOf("toDate")}
        >
          <Input
            id="leave-to"
            type="date"
            {...register("toDate")}
            {...ariaFor("leave-to", sheet.errorOf("toDate"))}
          />
        </FormField>
      </div>
      <FormField
        id="leave-reason"
        label={t("reason")}
        error={sheet.errorOf("reason")}
      >
        <Textarea
          id="leave-reason"
          rows={3}
          {...register("reason")}
          {...ariaFor("leave-reason", sheet.errorOf("reason"))}
        />
      </FormField>
      <FormField id="leave-file" label={t("attachmentOptional")}>
        <Input
          id="leave-file"
          type="file"
          accept="image/*,application/pdf"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </FormField>
    </FormSheet>
  )
}
