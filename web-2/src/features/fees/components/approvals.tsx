"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { useState } from "react"

import type {
  AdjustmentListItemDto,
  StudentDiscountListItemDto,
} from "~/api/generated/model"
import {
  adjustmentApprove,
  adjustmentReject,
  studentDiscountApprove,
  studentDiscountReject,
  useAdjustmentFindAll,
  useFeeApprovalPending,
  useStudentDiscountFindAll,
} from "~/api/generated/tenant-fees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { StudentPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  APPROVAL_VARIANT,
  refreshApprovals,
  useAdjustmentEffect,
  useDiscountPeriod,
  useDiscountValue,
} from "./adjustment-requests"

const TABS = ["adjustments", "discounts"] as const
/** Pending is the default (no `status` in the URL). */
const OTHER_STATUSES = ["approved", "rejected", "all"] as const
type Shown = (typeof OTHER_STATUSES)[number] | null

/** The API's status filter for what the list shows. */
const statusParam = (shown: Shown) =>
  shown === null
    ? { status: "pending" as const }
    : shown === "all"
      ? {}
      : { status: shown }

type Decision = { kind: "approve" | "reject"; id: string; label: string }

/**
 * `/app/fees/approvals` (PRD 6.10, `fees:approve_waiver`): waivers,
 * corrections and refunds on invoices, and discounts for students, wait
 * here until approved, or rejected with a reason. Pending first; decided
 * ones stay listed with who asked and who decided.
 */
export function Approvals() {
  const t = useTranslations("fees.approvals")
  const permissions = usePermissions()
  const mayDecide = allows(permissions, { permission: "fees:approve_waiver" })
  const [{ tab }, setTab] = useQueryStates(
    {
      tab: parseAsStringLiteral(TABS).withDefault("adjustments"),
      page: parseAsString,
    },
    { history: "push", scroll: false }
  )
  const pending = useFeeApprovalPending({ query: { enabled: mayDecide } }).data

  if (!mayDecide) return <NoAccess />

  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        void setTab({ tab: value as (typeof TABS)[number], page: null })
      }
      className="gap-4"
    >
      <TabsList>
        {TABS.map((value) => (
          <TabsTrigger key={value} value={value}>
            {t(`tabs.${value}`)}
            {!!pending?.[value] && (
              <Badge variant="secondary" className="ml-1 tabular-nums">
                {pending[value]}
                <span className="sr-only">{t("waiting")}</span>
              </Badge>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="adjustments">
        <AdjustmentApprovals />
      </TabsContent>
      <TabsContent value="discounts">
        <DiscountApprovals />
      </TabsContent>
    </Tabs>
  )
}

/** Approve and reject, with their confirmations and error sentences. */
function useDecisions(
  approve: (id: string) => Promise<unknown>,
  reject: (id: string, note: string) => Promise<unknown>
) {
  const t = useTranslations("fees.approvals")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const [deciding, setDeciding] = useState<Decision | null>(null)
  const mutation = useMutation({
    mutationFn: ({ decision, note }: { decision: Decision; note: string }) =>
      decision.kind === "approve"
        ? approve(decision.id)
        : reject(decision.id, note),
    onSuccess: async (_, { decision }) => {
      await refreshApprovals(queryClient)
      setDeciding(null)
      toast.add({
        title: decision.kind === "approve" ? t("approved") : t("rejected"),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const error = !mutation.error
    ? null
    : isApiError(mutation.error) && mutation.error.code === "NOT_PENDING"
      ? t("notPending")
      : isApiError(mutation.error) &&
          mutation.error.code === "INVALID_ADJUSTMENT"
        ? t("noLongerFits")
        : ta(apiErrorMessage(mutation.error))

  const open = (kind: Decision["kind"], id: string, label: string) => {
    mutation.reset()
    setDeciding({ kind, id, label })
  }

  const buttons = (id: string, label: string) => (
    <span className="flex flex-wrap justify-end gap-1">
      <Button
        size="sm"
        aria-label={t("approveOf", { what: label })}
        onClick={() => open("approve", id, label)}
      >
        {t("approve")}
      </Button>
      <Button
        size="sm"
        variant="outline"
        aria-label={t("rejectOf", { what: label })}
        onClick={() => open("reject", id, label)}
      >
        {t("reject")}
      </Button>
    </span>
  )

  const dialogs = (
    <>
      <ConfirmDialog
        open={deciding?.kind === "approve"}
        onOpenChange={(next) => !next && setDeciding(null)}
        title={t("approveTitle", { what: deciding?.label ?? "" })}
        description={t("approveDescription")}
        confirmLabel={t("approve")}
        destructive={false}
        pending={mutation.isPending}
        error={error}
        onConfirm={() => {
          if (deciding) mutation.mutate({ decision: deciding, note: "" })
        }}
      />
      <ConfirmDialog
        open={deciding?.kind === "reject"}
        onOpenChange={(next) => !next && setDeciding(null)}
        title={t("rejectTitle", { what: deciding?.label ?? "" })}
        description={t("rejectDescription")}
        confirmLabel={t("reject")}
        reason={{ label: t("rejectReason") }}
        pending={mutation.isPending}
        error={error}
        onConfirm={(note) => {
          if (deciding) mutation.mutate({ decision: deciding, note })
        }}
      />
    </>
  )

  return { buttons, dialogs }
}

/** Who asked and when; who decided, when and their note. */
function Trail({
  row,
}: {
  row: {
    requestedByName: string | null
    createdAt: string
    decidedByName: string | null
    decidedAt: string | null
    decisionNote: string | null
  }
}) {
  const t = useTranslations("fees.approvals")
  const f = useSchoolFormat()
  return (
    <span className="flex flex-col text-sm">
      <span>
        {t("askedBy", {
          name: row.requestedByName ?? "–",
          date: f.dateTime(row.createdAt),
        })}
      </span>
      {row.decidedAt && (
        <span className="text-muted-foreground">
          {t("decidedBy", {
            name: row.decidedByName ?? "–",
            date: f.dateTime(row.decidedAt),
          })}
        </span>
      )}
      {row.decisionNote && (
        <span className="text-muted-foreground">{row.decisionNote}</span>
      )}
    </span>
  )
}

function StatusFilter({
  value,
  onChange,
}: {
  value: Shown
  onChange: (value: Shown) => void
}) {
  const t = useTranslations("fees.approvals")
  return (
    <SelectFilter
      label={t("status")}
      allLabel={t("statuses.pending")}
      value={value}
      onChange={onChange}
      options={OTHER_STATUSES.map((value) => ({
        value,
        label: t(`statuses.${value}`),
      }))}
    />
  )
}

const adjustmentCol = columnHelper<AdjustmentListItemDto>()

function AdjustmentApprovals() {
  const t = useTranslations("fees.approvals")
  const ta = useTranslations("fees.adjustments")
  const effect = useAdjustmentEffect()
  const f = useSchoolFormat()
  const list = useListParams({
    status: parseAsStringLiteral(OTHER_STATUSES),
    student: parseAsString,
  })
  const { status, student } = list.filters
  const query = useAdjustmentFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...statusParam(status),
      ...(student && { studentId: student }),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const label = (a: AdjustmentListItemDto) =>
    t("adjustmentLabel", {
      type: ta(`types.${a.type}`),
      name: a.studentName,
    })
  const decisions = useDecisions(
    (id) => adjustmentApprove(id, {}),
    (id, note) => adjustmentReject(id, { note })
  )

  const columns = [
    adjustmentCol.accessor("studentName", {
      header: t("student"),
      enableHiding: false,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <Link
            href={`/app/students/${row.original.studentId}?tab=fees`}
            className="font-medium hover:underline"
          >
            {row.original.studentName}
          </Link>
          <span className="text-sm text-muted-foreground tabular-nums">
            {row.original.admissionNumber}
          </span>
        </span>
      ),
    }),
    adjustmentCol.accessor("type", {
      header: t("request"),
      cell: ({ row }) => {
        const line = row.original.invoiceLine
        return (
          <span className="flex flex-col">
            <span className="font-medium">
              {ta(`types.${row.original.type}`)}
            </span>
            <span>{effect(row.original)}</span>
            <span className="text-sm text-muted-foreground">
              <Link
                href={`/app/fees/invoices?invoice=${row.original.invoiceId}`}
                className="tabular-nums hover:underline"
              >
                {row.original.invoiceNumber}
              </Link>
              {line && ` · ${line.description} · ${f.month(line.period)}`}
            </span>
          </span>
        )
      },
    }),
    adjustmentCol.accessor("reason", {
      header: t("reason"),
      cell: ({ getValue }) => (
        <span className="line-clamp-3 max-w-xs">{getValue()}</span>
      ),
    }),
    adjustmentCol.accessor("createdAt", {
      header: t("trail"),
      cell: ({ row }) => <Trail row={row.original} />,
    }),
    adjustmentCol.accessor("status", {
      header: t("status"),
      cell: ({ row }) => (
        <Badge variant={APPROVAL_VARIANT[row.original.status]}>
          {t(`statuses.${row.original.status}`)}
        </Badge>
      ),
    }),
    adjustmentCol.display({
      id: "actions",
      header: () => <span className="sr-only">{t("actions")}</span>,
      cell: ({ row }) =>
        row.original.status === "pending" &&
        decisions.buttons(row.original.id, label(row.original)),
    }),
  ] satisfies DataTableColumn<AdjustmentListItemDto>[]

  return (
    <>
      <DataTable
        caption={t("adjustmentsCaption")}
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
          title: t("noAdjustments"),
          description: t("noAdjustmentsDescription"),
        }}
        toolbar={
          <>
            <StatusFilter
              value={status}
              onChange={(value) => list.setFilter("status", value)}
            />
            <StudentPicker
              className="w-full sm:w-56"
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
          </>
        }
      />
      {decisions.dialogs}
    </>
  )
}

const discountCol = columnHelper<StudentDiscountListItemDto>()

function DiscountApprovals() {
  const t = useTranslations("fees.approvals")
  const value = useDiscountValue()
  const period = useDiscountPeriod()
  const list = useListParams({
    status: parseAsStringLiteral(OTHER_STATUSES),
    student: parseAsString,
  })
  const { status, student } = list.filters
  const query = useStudentDiscountFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...statusParam(status),
      ...(student && { studentId: student }),
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const label = (d: StudentDiscountListItemDto) =>
    t("discountLabel", {
      type: d.discountType?.name ?? "",
      name: d.student?.fullName ?? "",
    })
  const decisions = useDecisions(
    (id) => studentDiscountApprove(id, {}),
    (id, note) => studentDiscountReject(id, { note })
  )

  const columns = [
    discountCol.accessor((row) => row.student?.fullName ?? "", {
      id: "student",
      header: t("student"),
      enableHiding: false,
      cell: ({ row }) => (
        <span className="flex flex-col">
          <Link
            href={`/app/students/${row.original.studentId}?tab=fees`}
            className="font-medium hover:underline"
          >
            {row.original.student?.fullName ?? "–"}
          </Link>
          <span className="text-sm text-muted-foreground tabular-nums">
            {row.original.student?.admissionNumber}
          </span>
        </span>
      ),
    }),
    discountCol.accessor((row) => row.discountType?.name ?? "", {
      id: "discount",
      header: t("request"),
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span className="font-medium">
            {row.original.discountType?.name ?? "–"}
          </span>
          <span>
            {value(row.original.discountType, row.original.valueOverride)}
            {row.original.valueOverride !== null && (
              <span className="text-sm text-muted-foreground">
                {" "}
                {t("instead", {
                  value: value(row.original.discountType, null),
                })}
              </span>
            )}
          </span>
          <span className="text-sm text-muted-foreground">
            {period(row.original)}
          </span>
        </span>
      ),
    }),
    discountCol.accessor((row) => row.reason ?? "", {
      id: "reason",
      header: t("reason"),
      cell: ({ getValue }) => (
        <span className="line-clamp-3 max-w-xs">{getValue() || "–"}</span>
      ),
    }),
    discountCol.accessor("createdAt", {
      header: t("trail"),
      cell: ({ row }) => <Trail row={row.original} />,
    }),
    discountCol.accessor("status", {
      header: t("status"),
      cell: ({ row }) => (
        <Badge variant={APPROVAL_VARIANT[row.original.status]}>
          {t(`statuses.${row.original.status}`)}
        </Badge>
      ),
    }),
    discountCol.display({
      id: "actions",
      header: () => <span className="sr-only">{t("actions")}</span>,
      cell: ({ row }) =>
        row.original.status === "pending" &&
        decisions.buttons(row.original.id, label(row.original)),
    }),
  ] satisfies DataTableColumn<StudentDiscountListItemDto>[]

  return (
    <>
      <DataTable
        caption={t("discountsCaption")}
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
          title: t("noDiscounts"),
          description: t("noDiscountsDescription"),
        }}
        toolbar={
          <>
            <StatusFilter
              value={status}
              onChange={(value) => list.setFilter("status", value)}
            />
            <StudentPicker
              className="w-full sm:w-56"
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
          </>
        }
      />
      {decisions.dialogs}
    </>
  )
}
