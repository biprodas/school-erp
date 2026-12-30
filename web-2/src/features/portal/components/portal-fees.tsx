"use client"

import { useMutation } from "@tanstack/react-query"
import {
  ChevronDownIcon,
  CircleCheckIcon,
  DownloadIcon,
  WalletIcon,
} from "lucide-react"
import dynamic from "next/dynamic"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import type {
  PortalFeesDto,
  PortalInvoiceDto,
  StatementPaymentDto,
} from "~/api/generated/model"
import { portalReceiptPdf, usePortalFees } from "~/api/generated/tenant-portal"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { childName } from "~/features/portal/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { useSelectedChild } from "../use-selected-child"
import { LoadFailed, NoChildren } from "./portal-states"

// Loaded with the first receipt: this page opens on slow phones.
const JobProgress = dynamic(
  () => import("~/features/jobs/jobs").then((m) => m.JobProgress),
  { ssr: false }
)

/** Paid bills and payments shown before "Show all". */
const FIRST = 6

/**
 * `/student/fees` (PRD 6.14): what the selected child owes, the bills
 * behind it, and past payments with their receipts.
 */
export function PortalFees() {
  const t = useTranslations("portal.fees")
  const locale = useLocale()
  const { children, child } = useSelectedChild()

  if (children.isPending) return <FeesSkeleton />
  if (children.isError) return <LoadFailed retry={children.refetch} />
  if (!child) return <NoChildren />
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("description", { name: childName(child, locale) })}
        </p>
      </header>
      {/* Keyed: another child starts from their own loading state. */}
      <ChildFees key={child.studentId} studentId={child.studentId} />
    </div>
  )
}

function ChildFees({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.fees")
  const query = usePortalFees(studentId)
  if (query.isPending) return <Skeleton aria-hidden className="h-72" />
  if (query.isError) return <LoadFailed retry={query.refetch} />
  const { invoices, payments } = query.data
  const due = invoices.filter((i) => i.outstanding > 0)
  const settled = invoices.filter((i) => i.outstanding <= 0).reverse()

  return (
    <>
      <Dues fees={query.data} due={due} />
      {due.length > 0 && (
        <Section id="fees-due" title={t("toPay")}>
          <ul className="divide-y rounded-xl border bg-card">
            {due.map((invoice) => (
              <Bill key={invoice.id} invoice={invoice} />
            ))}
          </ul>
        </Section>
      )}
      <Section id="fees-payments" title={t("payments")}>
        {payments.length ? (
          <Shortened
            items={payments}
            render={(p) => <Payment key={p.id} payment={p} />}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{t("noPayments")}</p>
        )}
      </Section>
      {settled.length > 0 && (
        <Section id="fees-settled" title={t("settled")}>
          <Shortened
            items={settled}
            render={(i) => <Bill key={i.id} invoice={i} />}
          />
        </Section>
      )}
    </>
  )
}

function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** The latest few, and the rest when asked for. */
function Shortened<T>({
  items,
  render,
}: {
  items: T[]
  render: (item: T) => React.ReactNode
}) {
  const t = useTranslations("portal.fees")
  const f = useSchoolFormat()
  const [all, setAll] = useState(false)
  return (
    <>
      <ul className="divide-y rounded-xl border bg-card">
        {(all ? items : items.slice(0, FIRST)).map(render)}
      </ul>
      {!all && items.length > FIRST && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setAll(true)}
        >
          {t("showAll", { count: f.number(items.length) })}
        </Button>
      )}
    </>
  )
}

function Dues({ fees, due }: { fees: PortalFeesDto; due: PortalInvoiceDto[] }) {
  const t = useTranslations("portal.fees")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const next = due.find((i) => i.dueDate >= today)
  const owes = fees.outstanding > 0

  return (
    <section
      aria-labelledby="fees-summary"
      className="flex flex-col gap-2 rounded-xl border bg-card p-4"
    >
      <h2
        id="fees-summary"
        className="flex items-center gap-2 text-sm text-muted-foreground [&_svg]:size-4"
      >
        {owes ? <WalletIcon aria-hidden /> : <CircleCheckIcon aria-hidden />}
        {t("outstanding")}
      </h2>
      <p className="text-3xl font-semibold tracking-tight tabular-nums">
        {owes ? f.money(fees.outstanding) : t("nothingDue")}
      </p>
      {fees.overdue > 0 && (
        <p className="text-sm font-medium text-destructive">
          {t("overdueAmount", { amount: f.money(fees.overdue) })}
        </p>
      )}
      {next && (
        <p className="text-sm text-muted-foreground">
          {t("nextDue", {
            amount: f.money(next.outstanding),
            date: f.date(next.dueDate),
          })}
        </p>
      )}
      {/* Paying online goes here (PRD 6.10, Phase 1b). */}
      {owes && (
        <p className="border-t pt-2 text-sm text-muted-foreground">
          {t("howToPay")}
        </p>
      )}
    </section>
  )
}

function Bill({ invoice: i }: { invoice: PortalInvoiceDto }) {
  const t = useTranslations("portal.fees")
  const ts = useTranslations("fees.invoices.statuses")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const owed = i.outstanding > 0
  const overdue = owed && i.dueDate < today
  const discount = i.lines.reduce((sum, l) => sum + l.discount, 0)
  const rows: [string, number][] = [
    ...i.lines.map((l): [string, number] => [l.description, l.amount]),
    ...(discount ? [[t("discount"), -discount] as [string, number]] : []),
    ...(i.adjustedTotal
      ? [[t("adjusted"), -i.adjustedTotal] as [string, number]]
      : []),
    ...(i.paid ? [[t("paid"), -i.paid] as [string, number]] : []),
  ]

  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="font-medium">{f.month(i.period)}</span>
            <span className="text-sm text-muted-foreground">
              {t("dueOn", { date: f.date(i.dueDate) })}
            </span>
          </span>
          <span className="flex flex-col items-end gap-1">
            <span className="font-semibold tabular-nums">
              {f.money(owed ? i.outstanding : i.netTotal)}
            </span>
            <span className="flex flex-wrap justify-end gap-1">
              {(i.status !== "open" || !overdue) && (
                <Badge variant={owed ? "outline" : "secondary"}>
                  {ts(i.status)}
                </Badge>
              )}
              {overdue && <Badge variant="destructive">{t("overdue")}</Badge>}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="flex flex-col gap-2 px-4 pb-4 text-sm">
          <p className="text-muted-foreground">
            {t("billNumber", { number: i.number })}
          </p>
          <dl className="flex flex-col gap-1">
            {rows.map(([label, amount], index) => (
              <div key={index} className="flex justify-between gap-4">
                <dt className="min-w-0 break-words text-muted-foreground">
                  {label}
                </dt>
                <dd className="tabular-nums">{f.money(amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t pt-1 font-medium">
              <dt>{t("left")}</dt>
              <dd className="tabular-nums">{f.money(i.outstanding)}</dd>
            </div>
          </dl>
        </div>
      </details>
    </li>
  )
}

function Payment({ payment: p }: { payment: StatementPaymentDto }) {
  const t = useTranslations("portal.fees")
  const tr = useTranslations("fees.receipt")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const cancelled = p.status === "reversed"
  const [jobId, setJobId] = useState<string | null>(null)
  const receipt = useMutation({
    mutationFn: (receiptId: string) =>
      portalReceiptPdf(receiptId, { paper: "A4" }),
    onSuccess: (job) => setJobId(job.id),
  })
  const number = p.receiptNumber ?? "–"

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1">
          <span
            className={cn(
              "font-semibold tabular-nums",
              cancelled && "text-muted-foreground line-through"
            )}
          >
            {f.money(p.applied)}
          </span>
          {p.applied !== p.amount && (
            <span className="text-sm text-muted-foreground">
              {t("partOf", { amount: f.money(p.amount) })}
            </span>
          )}
          <span className="text-sm text-muted-foreground">
            {[
              f.date(p.receivedAt),
              tr(`channels.${p.channel}`),
              t("receiptOf", { number }),
            ].join(" · ")}
          </span>
        </span>
        {cancelled ? (
          <Badge variant="outline">{t("cancelled")}</Badge>
        ) : (
          p.receiptId &&
          !jobId && (
            <Button
              variant="outline"
              size="sm"
              focusableWhenDisabled
              aria-label={t("receiptOf", { number })}
              disabled={receipt.isPending}
              onClick={() => receipt.mutate(p.receiptId!)}
            >
              <DownloadIcon data-icon="inline-start" />
              {t("receipt")}
            </Button>
          )
        )}
      </div>
      {receipt.error && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(receipt.error))}
        </p>
      )}
      {jobId && (
        <JobProgress jobId={jobId} label={t("receiptOf", { number })} />
      )}
    </li>
  )
}

function FeesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
