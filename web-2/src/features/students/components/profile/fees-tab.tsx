"use client"

import { BanknoteIcon, BadgePercentIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import {
  useInvoiceStatement,
  useStudentDiscountFindAll,
} from "~/api/generated/tenant-fees"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { allows } from "~/features/access/permissions"
import {
  APPROVAL_VARIANT,
  DiscountRequestSheet,
  useDiscountPeriod,
  useDiscountValue,
} from "~/features/fees/components/adjustment-requests"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

const INVOICE_VARIANT = {
  open: "outline",
  partially_paid: "secondary",
  paid: "default",
  cancelled: "outline",
} as const

/**
 * The student's fee statement (PRD 6.10): what was billed, discounted,
 * adjusted and paid, what is owed, every invoice, and the payments that
 * settled them, including the student's part of a guardian's payment for
 * several children. Newest first. Opens an invoice or payment on its own
 * page, and collecting goes to the counter with the student chosen. Lists
 * the student's discounts, and asks for one (`fees:adjust`).
 */
export function FeesTab({
  studentId,
  studentName,
}: {
  studentId: string
  studentName: string
}) {
  const t = useTranslations("students.profile.fees")
  const ti = useTranslations("fees.invoices")
  const tr = useTranslations("fees.receipt")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const mayCollect = allows(permissions, { permission: "fees:collect" })
  const mayOpenPayments = allows(permissions, {
    permission: ["fees:collect", "ledger:read"],
  })
  const mayAdjust = allows(permissions, { permission: "fees:adjust" })
  const [requesting, setRequesting] = useState(false)
  const query = useInvoiceStatement(studentId)
  const statement = query.data

  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {ta(apiErrorMessage(query.error))}
      </p>
    )
  }
  if (!statement) return <Skeleton className="h-64" />

  const invoices = [...statement.invoices].reverse()
  const totals: [string, number][] = [
    [t("billed"), statement.billed],
    ...(statement.discounts
      ? [[t("discounts"), -statement.discounts] as [string, number]]
      : []),
    ...(statement.adjusted
      ? [[t("adjusted"), -statement.adjusted] as [string, number]]
      : []),
    [t("paid"), -statement.collected],
  ]

  return (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="fees-summary"
        className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"
      >
        <h3 id="fees-summary" className="sr-only">
          {t("summary")}
        </h3>
        <dl className="flex w-full max-w-sm flex-col gap-1 text-sm">
          {totals.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="tabular-nums">{f.money(amount)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t pt-1 font-medium">
            <dt>{t("outstanding")}</dt>
            <dd className="tabular-nums">{f.money(statement.outstanding)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          {mayCollect && statement.outstanding > 0 && (
            <Link
              href={`/app/fees/collect?student=${studentId}`}
              className={buttonVariants()}
            >
              <BanknoteIcon data-icon="inline-start" />
              {t("collect")}
            </Link>
          )}
          {mayAdjust && (
            <Button variant="outline" onClick={() => setRequesting(true)}>
              <BadgePercentIcon data-icon="inline-start" />
              {t("requestDiscount")}
            </Button>
          )}
        </div>
      </section>

      <Discounts studentId={studentId} />

      <section aria-labelledby="fees-invoices" className="flex flex-col gap-2">
        <h3 id="fees-invoices" className="font-medium">
          {t("invoices")}
        </h3>
        {invoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noInvoices")}</p>
        ) : (
          <Table>
            <caption className="sr-only">{t("invoices")}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("invoice")}</TableHead>
                <TableHead>{t("due")}</TableHead>
                <TableHead className="text-right">{t("billed")}</TableHead>
                <TableHead className="text-right">{t("outstanding")}</TableHead>
                <TableHead>{t("status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell>
                    <span className="flex flex-col">
                      <Link
                        href={`/app/fees/invoices?invoice=${invoice.id}`}
                        className="font-medium tabular-nums hover:underline"
                      >
                        {invoice.number}
                      </Link>
                      <span className="text-sm text-muted-foreground">
                        {f.month(invoice.period)}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>{f.date(invoice.dueDate)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(invoice.netTotal)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {invoice.status === "cancelled"
                      ? "–"
                      : f.money(invoice.outstanding)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={INVOICE_VARIANT[invoice.status]}>
                      {ti(`statuses.${invoice.status}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="fees-payments" className="flex flex-col gap-2">
        <h3 id="fees-payments" className="font-medium">
          {t("payments")}
        </h3>
        {statement.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noPayments")}</p>
        ) : (
          <Table>
            <caption className="sr-only">{t("payments")}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("receipt")}</TableHead>
                <TableHead>{t("received")}</TableHead>
                <TableHead>{t("method")}</TableHead>
                <TableHead className="text-right">{t("amount")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statement.payments.map((payment) => {
                const cancelled = payment.status === "reversed"
                return (
                  <TableRow key={payment.id}>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-2">
                        {mayOpenPayments ? (
                          <Link
                            href={`/app/fees/payments?payment=${payment.id}`}
                            className="font-medium tabular-nums hover:underline"
                          >
                            {payment.receiptNumber ?? "–"}
                          </Link>
                        ) : (
                          <span className="tabular-nums">
                            {payment.receiptNumber ?? "–"}
                          </span>
                        )}
                        {cancelled && (
                          <Badge variant="outline">{t("cancelled")}</Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>{f.dateTime(payment.receivedAt)}</TableCell>
                    <TableCell>{tr(`channels.${payment.channel}`)}</TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        cancelled && "text-muted-foreground line-through"
                      )}
                    >
                      <span className="flex flex-col">
                        <span>{f.money(payment.applied)}</span>
                        {payment.applied !== payment.amount && (
                          <span className="text-sm text-muted-foreground">
                            {t("partOf", { amount: f.money(payment.amount) })}
                          </span>
                        )}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </section>
      {mayAdjust && (
        <DiscountRequestSheet
          open={requesting}
          onOpenChange={setRequesting}
          studentId={studentId}
          studentName={studentName}
        />
      )}
    </div>
  )
}

/** The student's discounts, newest first, with where each stands. */
function Discounts({ studentId }: { studentId: string }) {
  const t = useTranslations("students.profile.fees")
  const ta = useTranslations("fees.approvals")
  const value = useDiscountValue()
  const period = useDiscountPeriod()
  const items =
    useStudentDiscountFindAll({ studentId, limit: 100 }).data?.items ?? []
  if (items.length === 0) return null

  return (
    <section aria-labelledby="fees-discounts" className="flex flex-col gap-2">
      <h3 id="fees-discounts" className="font-medium">
        {t("studentDiscounts")}
      </h3>
      <ul className="flex flex-col divide-y rounded-lg border text-sm">
        {items.map((d) => (
          <li
            key={d.id}
            className="flex flex-wrap items-center justify-between gap-2 p-3"
          >
            <span className="flex flex-col">
              <span className="font-medium">
                {d.discountType?.name ?? "–"}
                {" · "}
                {value(d.discountType, d.valueOverride)}
              </span>
              <span className="text-muted-foreground">{period(d)}</span>
              {d.decisionNote && (
                <span className="text-muted-foreground">{d.decisionNote}</span>
              )}
            </span>
            <Badge variant={APPROVAL_VARIANT[d.status]}>
              {ta(`statuses.${d.status}`)}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  )
}
