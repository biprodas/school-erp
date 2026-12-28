"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { BanknoteIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { PaymentListItemDto } from "~/api/generated/model"
import {
  receiptCancel,
  usePaymentFindAll,
  usePaymentReceipt,
} from "~/api/generated/tenant-fees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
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
import { StudentPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { ReceiptPrint } from "./receipt-print"

/** A payment's receipt is valid, or cancelled (the payment reversed). */
export const PAYMENT_STATUSES = ["completed", "reversed"] as const

const col = columnHelper<PaymentListItemDto>()

/** Who paid: the student, or the guardian who paid for their children. */
function usePayer() {
  const t = useTranslations("fees.payments")
  return (payment: {
    student?: { fullName: string } | null
    payerGuardian?: { name: string } | null
  }) =>
    payment.student?.fullName ??
    (payment.payerGuardian
      ? t("guardianPayer", { name: payment.payerGuardian.name })
      : "–")
}

/**
 * `/app/fees/payments` (PRD 6.10): payments newest first, by date range,
 * status and student, each with its receipt number and who took it. A
 * payment opens in a sheet (`?payment=`) with what it settled, printing,
 * and cancelling its receipt with a reason (`fees:cancel_receipt`).
 */
export function Payments() {
  const t = useTranslations("fees.payments")
  const tr = useTranslations("fees.receipt")
  const tTable = useTranslations("dataTable")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const mayRead = allows(permissions, {
    permission: ["fees:collect", "ledger:read"],
  })
  const mayCollect = allows(permissions, { permission: "fees:collect" })
  const payer = usePayer()
  const list = useListParams({
    from: parseAsString,
    to: parseAsString,
    status: parseAsStringLiteral(PAYMENT_STATUSES),
    student: parseAsString,
  })
  const { from, to, status, student } = list.filters
  const [openId, setOpenId] = useQueryState("payment", parseAsString)
  const query = usePaymentFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(from && { from }),
      ...(to && { to }),
      ...(status && { status }),
      ...(student && { studentId: student }),
    },
    { query: { placeholderData: keepPreviousData, enabled: mayRead } }
  )

  if (!mayRead) return <NoAccess />

  const columns = [
    col.accessor((row) => row.receiptNumber ?? "", {
      id: "receipt",
      header: t("receipt"),
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          variant="link"
          className="h-auto p-0 font-medium tabular-nums"
          onClick={() => void setOpenId(row.original.id)}
        >
          {row.original.receiptNumber ?? "–"}
        </Button>
      ),
    }),
    col.accessor((row) => payer(row), {
      id: "payer",
      header: t("payer"),
      cell: ({ row, getValue }) =>
        row.original.studentId ? (
          <Link
            href={`/app/students/${row.original.studentId}`}
            className="hover:underline"
          >
            {getValue()}
          </Link>
        ) : (
          getValue()
        ),
    }),
    col.accessor("amount", {
      header: t("amount"),
      cell: ({ row, getValue }) => (
        <span
          className={cn(
            "block text-right tabular-nums",
            row.original.status === "reversed" &&
              "text-muted-foreground line-through"
          )}
        >
          {f.money(getValue())}
        </span>
      ),
    }),
    col.accessor("channel", {
      header: t("method"),
      cell: ({ row, getValue }) => (
        <span className="flex flex-col">
          <span>{tr(`channels.${getValue()}`)}</span>
          {row.original.reference && (
            <span className="text-sm text-muted-foreground">
              {row.original.reference}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("receivedAt", {
      header: t("received"),
      cell: ({ row, getValue }) => (
        <span className="flex flex-col">
          <span>{f.dateTime(getValue())}</span>
          {row.original.receivedByName && (
            <span className="text-sm text-muted-foreground">
              {t("by", { name: row.original.receivedByName })}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => (
        <Badge variant={getValue() === "reversed" ? "outline" : "secondary"}>
          {t(`statuses.${getValue()}`)}
        </Badge>
      ),
    }),
  ]

  const collect = mayCollect ? (
    <Link href="/app/fees/collect" className={buttonVariants()}>
      <BanknoteIcon data-icon="inline-start" />
      {t("collect")}
    </Link>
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
          action: collect,
        }}
        toolbar={
          <>
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label htmlFor="payments-from">{t("from")}</Label>
              <Input
                id="payments-from"
                type="date"
                value={from ?? ""}
                max={to ?? undefined}
                onChange={(event) =>
                  list.setFilter("from", event.target.value || null)
                }
              />
            </div>
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label htmlFor="payments-to">{t("to")}</Label>
              <Input
                id="payments-to"
                type="date"
                value={to ?? ""}
                min={from ?? undefined}
                onChange={(event) =>
                  list.setFilter("to", event.target.value || null)
                }
              />
            </div>
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={PAYMENT_STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <StudentPicker
              className="w-full sm:w-56"
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
            {collect && <div className="sm:ml-auto">{collect}</div>}
          </>
        }
      />
      <PaymentSheet paymentId={openId} onClose={() => void setOpenId(null)} />
    </>
  )
}

/**
 * One payment through its receipt: payer, amount, method, who took it,
 * the invoice lines it settled, printing, and cancelling the receipt,
 * which reverses the payment and puts what it settled back on the
 * invoices. A cancelled receipt stays, marked with who cancelled it, when
 * and why.
 */
function PaymentSheet({
  paymentId,
  onClose,
}: {
  paymentId: string | null
  onClose: () => void
}) {
  const t = useTranslations("fees.payments")
  const tr = useTranslations("fees.receipt")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const payer = usePayer()
  const queryClient = useQueryClient()
  const query = usePaymentReceipt(paymentId ?? "", {
    query: { enabled: !!paymentId },
  })
  const receipt = query.data
  const payment = receipt?.payment
  const [cancelling, setCancelling] = useState(false)
  const cancel = useMutation({
    mutationFn: (reason: string) => receiptCancel(receipt!.id, { reason }),
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/payments",
        "/api/receipts",
        "/api/invoices",
        "/api/fees"
      )
      setCancelling(false)
      toast.add({ title: t("cancelled"), type: "success", timeout: 4000 })
    },
  })
  const cancelError = !cancel.error
    ? null
    : isApiError(cancel.error) && cancel.error.code === "PAYMENT_REFUNDED"
      ? t("refunded")
      : isApiError(cancel.error) && cancel.error.code === "RECEIPT_CANCELLED"
        ? t("alreadyCancelled")
        : ta(apiErrorMessage(cancel.error))
  const valid = receipt?.status === "valid"
  const mayCancel =
    valid && allows(permissions, { permission: "fees:cancel_receipt" })
  // A guardian's payment can settle several children's invoices.
  const severalStudents =
    new Set(receipt?.allocations.map((a) => a.studentId)).size > 1

  return (
    <Sheet
      open={paymentId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {receipt
              ? t("receiptTitle", { number: receipt.number })
              : t("payment")}
          </SheetTitle>
          <SheetDescription>
            {payment ? payer(payment) : t("loading")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          {query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(query.error))}
            </p>
          ) : !receipt || !payment ? (
            <Skeleton className="h-48" />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">{t("amount")}</dt>
                  <dd className="font-medium tabular-nums">
                    {f.money(payment.amount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("status")}</dt>
                  <dd>
                    <Badge variant={valid ? "secondary" : "outline"}>
                      {t(`statuses.${payment.status}`)}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("method")}</dt>
                  <dd>
                    {tr(`channels.${payment.channel}`)}
                    {payment.reference && ` · ${payment.reference}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("received")}</dt>
                  <dd>
                    {f.dateTime(receipt.issuedAt)}
                    {receipt.issuedByName && (
                      <span className="block text-muted-foreground">
                        {t("by", { name: receipt.issuedByName })}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              {!valid && (
                <p className="rounded-lg border border-dashed p-3 text-sm">
                  {t("cancelledOn", {
                    date: receipt.cancelledAt
                      ? f.dateTime(receipt.cancelledAt)
                      : "–",
                    name: receipt.cancelledByName ?? "–",
                    reason: receipt.cancelReason ?? "–",
                  })}
                </p>
              )}

              <Table>
                <caption className="sr-only">{t("settledCaption")}</caption>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settled")}</TableHead>
                    <TableHead>{t("invoice")}</TableHead>
                    <TableHead className="text-right">{t("amount")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipt.allocations.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <span className="flex flex-col">
                          <span>
                            {a.description}
                            <span className="text-muted-foreground">
                              {" · "}
                              {f.month(a.period)}
                            </span>
                          </span>
                          {severalStudents && (
                            <span className="text-sm text-muted-foreground">
                              {a.studentName}
                            </span>
                          )}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/app/fees/invoices?invoice=${a.invoiceId}`}
                          className="tabular-nums hover:underline"
                        >
                          {a.invoiceNumber}
                        </Link>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right tabular-nums",
                          a.reversedAt && "text-muted-foreground line-through"
                        )}
                      >
                        {f.money(a.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <ReceiptPrint receiptId={receipt.id} />
            </>
          )}
        </div>
        {mayCancel && (
          <SheetFooter>
            <Button
              variant="outline"
              onClick={() => {
                cancel.reset()
                setCancelling(true)
              }}
            >
              {t("cancel")}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title={t("cancelTitle", { number: receipt?.number ?? "" })}
        description={t("cancelDescription", {
          amount: payment ? f.money(payment.amount) : "",
        })}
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
