"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { ReceiptTextIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { InvoiceViewDto } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  invoiceCancel,
  useInvoiceFindAll,
  useInvoiceFindOne,
} from "~/api/generated/tenant-fees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import {
  ClassPicker,
  SectionPicker,
  StudentPicker,
} from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import {
  AdjustmentRequestSheet,
  InvoiceAdjustments,
} from "./adjustment-requests"
import { BillingRunSheet } from "./billing-run"

export const INVOICE_STATUSES = [
  "open",
  "partially_paid",
  "paid",
  "cancelled",
] as const

const STATUS_VARIANT = {
  open: "outline",
  partially_paid: "secondary",
  paid: "default",
  cancelled: "outline",
} as const

const col = columnHelper<InvoiceViewDto>()

/** "Class 6 – A", from an invoice's enrollment. */
const placement = (invoice: InvoiceViewDto) => {
  const e = invoice.enrollment
  if (!e) return null
  return [e.schoolClass?.name, e.section?.name].filter(Boolean).join(" – ")
}

/**
 * `/app/fees/invoices` (PRD 6.10): invoices by month, class, section,
 * status and student, with billing a month (`fees:bill`) and an invoice's
 * lines in a sheet, where one nothing is paid against can be cancelled.
 */
export function Invoices() {
  const t = useTranslations("fees.invoices")
  const tTable = useTranslations("dataTable")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const mayBill = allows(permissions, { permission: "fees:bill" })
  const list = useListParams({
    period: parseAsString,
    class: parseAsString,
    section: parseAsString,
    status: parseAsStringLiteral(INVOICE_STATUSES),
    student: parseAsString,
  })
  const { period, status, student } = list.filters
  const classId = list.filters.class
  const section = list.filters.section
  const [openId, setOpenId] = useQueryState("invoice", parseAsString)
  const [billing, setBilling] = useState(false)
  const session =
    useAcademicYearFindCurrent({ query: { retry: false } }).data?.id ?? null
  const query = useInvoiceFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(period && { period }),
      ...(classId && { classId }),
      ...(section && { sectionId: section }),
      ...(status && { status }),
      ...(student && { studentId: student }),
    },
    {
      query: {
        placeholderData: keepPreviousData,
        enabled: allows(permissions, { permission: "fees:read" }),
      },
    }
  )

  if (!allows(permissions, { permission: "fees:read" })) return <NoAccess />

  const columns = [
    col.accessor("number", {
      header: t("number"),
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          variant="link"
          className="h-auto p-0 font-medium tabular-nums"
          onClick={() => void setOpenId(row.original.id)}
        >
          {row.original.number}
        </Button>
      ),
    }),
    col.accessor((row) => row.student?.fullName ?? "", {
      id: "student",
      header: t("student"),
      cell: ({ row }) => (
        <Link
          href={`/app/students/${row.original.studentId}`}
          className="flex flex-col hover:underline"
        >
          <span>{row.original.student?.fullName ?? "–"}</span>
          <span className="text-sm text-muted-foreground">
            {placement(row.original)}
          </span>
        </Link>
      ),
    }),
    col.accessor("period", {
      header: t("month"),
      cell: ({ getValue }) => f.month(getValue()),
    }),
    col.accessor("dueDate", {
      header: t("due"),
      cell: ({ getValue }) => f.date(getValue()),
    }),
    col.accessor("netTotal", {
      header: t("billed"),
      cell: ({ getValue }) => (
        <span className="block text-right tabular-nums">
          {f.money(getValue())}
        </span>
      ),
    }),
    col.accessor("outstanding", {
      header: t("outstanding"),
      cell: ({ getValue }) => (
        <span
          className={cn(
            "block text-right tabular-nums",
            getValue() > 0 && "font-medium"
          )}
        >
          {f.money(getValue())}
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => (
        <Badge variant={STATUS_VARIANT[getValue()]}>
          {t(`statuses.${getValue()}`)}
        </Badge>
      ),
    }),
  ]

  const bill = mayBill ? (
    <Button onClick={() => setBilling(true)}>
      <ReceiptTextIcon data-icon="inline-start" />
      {t("billMonth")}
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
        isPending={query.isPending}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error}
        onRetry={() => void query.refetch()}
        filtered={list.filtered}
        onClearFilters={list.clearFilters}
        onRowClick={(row) => void setOpenId(row.id)}
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: bill,
        }}
        toolbar={
          <>
            <div className="flex w-full flex-col gap-1.5 sm:w-44">
              <Label htmlFor="invoice-period">{t("month")}</Label>
              <Input
                id="invoice-period"
                type="month"
                value={period ?? ""}
                onChange={(event) =>
                  list.setFilter("period", event.target.value || null)
                }
              />
            </div>
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={INVOICE_STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <ClassPicker
              className="w-full sm:w-44"
              value={classId}
              onChange={(id) => {
                list.setFilter("section", null)
                list.setFilter("class", id)
              }}
              clearable
            />
            <SectionPicker
              academicYearId={session}
              classId={classId}
              className="w-full sm:w-44"
              value={section}
              onChange={(id) => list.setFilter("section", id)}
              clearable
            />
            <StudentPicker
              className="w-full sm:w-56"
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
            {bill && <div className="sm:ml-auto">{bill}</div>}
          </>
        }
      />
      <InvoiceSheet
        invoiceId={openId}
        onClose={() => void setOpenId(null)}
        mayCancel={mayBill}
      />
      {mayBill && (
        <BillingRunSheet
          open={billing}
          onOpenChange={setBilling}
          onShowInvoices={(month) => {
            list.clearFilters()
            list.setFilter("period", month)
          }}
        />
      )}
    </>
  )
}

/** One invoice: its lines, what is paid and owed, and cancelling it. */
function InvoiceSheet({
  invoiceId,
  onClose,
  mayCancel,
}: {
  invoiceId: string | null
  onClose: () => void
  mayCancel: boolean
}) {
  const t = useTranslations("fees.invoices")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const query = useInvoiceFindOne(invoiceId ?? "", {
    query: { enabled: !!invoiceId },
  })
  const invoice = query.data
  const permissions = usePermissions()
  const [cancelling, setCancelling] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  const cancel = useMutation({
    mutationFn: (reason: string) => invoiceCancel(invoiceId!, { reason }),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/invoices", "/api/fees")
      setCancelling(false)
      toast.add({ title: t("cancelled"), type: "success", timeout: 4000 })
    },
  })
  const cancelError = !cancel.error
    ? null
    : isApiError(cancel.error) && cancel.error.code === "INVOICE_HAS_PAYMENTS"
      ? t("hasPayments")
      : ta(apiErrorMessage(cancel.error))

  const paid = invoice ? invoice.allocatedTotal - invoice.refundedTotal : 0
  const canCancel =
    mayCancel &&
    !!invoice &&
    invoice.status !== "cancelled" &&
    invoice.allocatedTotal === 0
  const canAdjust =
    !!invoice &&
    invoice.status !== "cancelled" &&
    allows(permissions, { permission: "fees:adjust" })

  return (
    <Sheet
      open={invoiceId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {invoice
              ? t("invoiceTitle", { number: invoice.number })
              : t("invoice")}
          </SheetTitle>
          <SheetDescription>
            {invoice
              ? [invoice.student?.fullName, placement(invoice)]
                  .filter(Boolean)
                  .join(" · ")
              : t("loading")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          {query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(query.error))}
            </p>
          ) : !invoice ? (
            <Skeleton className="h-48" />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">{t("month")}</dt>
                  <dd>{f.month(invoice.period)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("status")}</dt>
                  <dd>
                    <Badge variant={STATUS_VARIANT[invoice.status]}>
                      {t(`statuses.${invoice.status}`)}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("issued")}</dt>
                  <dd>{f.date(invoice.issueDate)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("due")}</dt>
                  <dd>{f.date(invoice.dueDate)}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-muted-foreground">
                    {t("bankReference")}
                  </dt>
                  <dd className="font-mono">{invoice.bankReference}</dd>
                </div>
              </dl>

              {invoice.status === "cancelled" && (
                <p className="rounded-lg border border-dashed p-3 text-sm">
                  {t("cancelledOn", {
                    date: invoice.cancelledAt
                      ? f.dateTime(invoice.cancelledAt)
                      : "–",
                    reason: invoice.cancelReason ?? "–",
                  })}
                </p>
              )}

              <Table>
                <caption className="sr-only">{t("linesCaption")}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("line")}</TableHead>
                    <TableHead className="text-right">{t("amount")}</TableHead>
                    <TableHead className="text-right">
                      {t("discount")}
                    </TableHead>
                    <TableHead className="text-right">
                      {t("outstanding")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoice.lines?.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>
                        {line.feeHead?.name ?? line.description}
                        {line.kind === "fine" && (
                          <span className="text-muted-foreground">
                            {" · "}
                            {t("fine")}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {f.money(line.amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {line.discount ? f.money(-line.discount) : "–"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {invoice.status === "cancelled"
                          ? "–"
                          : f.money(line.outstanding)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {invoice.status !== "cancelled" && (
                <dl className="flex flex-col gap-1 text-sm">
                  {[
                    [t("billed"), invoice.netTotal],
                    ...(invoice.adjustedTotal
                      ? [[t("adjusted"), -invoice.adjustedTotal] as const]
                      : []),
                    [t("paid"), -paid],
                  ].map(([label, amount]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="tabular-nums">
                        {f.money(amount as number)}
                      </dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4 border-t pt-1 font-medium">
                    <dt>{t("outstanding")}</dt>
                    <dd className="tabular-nums">
                      {f.money(invoice.outstanding)}
                    </dd>
                  </div>
                </dl>
              )}

              <InvoiceAdjustments invoiceId={invoice.id} />
            </>
          )}
        </div>
        {(canCancel || canAdjust) && (
          <SheetFooter className="flex-row flex-wrap justify-end">
            {canAdjust && (
              <Button variant="outline" onClick={() => setAdjusting(true)}>
                {t("adjust")}
              </Button>
            )}
            {canCancel && (
              <Button
                variant="outline"
                onClick={() => {
                  cancel.reset()
                  setCancelling(true)
                }}
              >
                {t("cancel")}
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
      {invoice && canAdjust && (
        <AdjustmentRequestSheet
          open={adjusting}
          onOpenChange={setAdjusting}
          invoice={invoice}
        />
      )}
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("cancelTitle", { number: invoice?.number ?? "" })}
        description={t("cancelDescription")}
        confirmLabel={t("cancel")}
        destructive
        reason={{ label: t("cancelReason") }}
        pending={cancel.isPending}
        error={cancelError}
        onConfirm={(reason) => cancel.mutate(reason)}
      />
    </Sheet>
  )
}
