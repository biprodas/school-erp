"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PrinterIcon, RotateCcwIcon, UserRoundSearchIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState } from "react"

import type { ReceiptViewDto } from "~/api/generated/model"
import { useEnrollmentFindAll } from "~/api/generated/tenant-enrollments"
import {
  paymentCollect,
  receiptPdf,
  useInvoiceStatement,
} from "~/api/generated/tenant-fees"
import { useStudentFindOne } from "~/api/generated/tenant-students"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { JobProgress } from "~/features/jobs/jobs"
import { StudentPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { newIdempotencyKey } from "~/lib/idempotency-key"
import { moneyInput, parseMoney } from "~/lib/money"

import { allocate, openLines } from "../allocate"

export const CHANNELS = ["cash", "cheque", "card", "bank_slip"] as const
type Channel = (typeof CHANNELS)[number]
const PAPERS = ["80mm", "A4"] as const

/** Codes meaning the dues changed under the cashier (another counter). */
const STALE = new Set([
  "PAYMENT_EXCEEDS_DUE",
  "ALLOCATION_EXCEEDS_LINE",
  "UNKNOWN_LINE",
])

/**
 * `/app/fees/collect` (PRD 6.10, workflow 7.3 step 5): the counter. Find
 * a student by name, student ID or guardian phone, see what they owe by
 * invoice line, type the amount and method, see which lines it settles
 * (oldest due first), and collect. The receipt prints on 80 mm or A4.
 */
export function Collect() {
  const t = useTranslations("fees.collect")
  const permissions = usePermissions()
  const [studentId, setStudentId] = useQueryState("student", parseAsString)

  if (!allows(permissions, { permission: "fees:collect" })) return <NoAccess />

  return (
    <div className="flex flex-col gap-6">
      <StudentPicker
        className="w-full max-w-md"
        label={t("findStudent")}
        value={studentId}
        onChange={(id) => void setStudentId(id)}
        clearable
      />
      {studentId ? (
        <CollectFor
          key={studentId}
          studentId={studentId}
          onNext={() => void setStudentId(null)}
        />
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <UserRoundSearchIcon className="size-4" />
          {t("findHint")}
        </p>
      )}
    </div>
  )
}

function CollectFor({
  studentId,
  onNext,
}: {
  studentId: string
  onNext: () => void
}) {
  const t = useTranslations("fees.collect")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const queryClient = useQueryClient()
  const student = useStudentFindOne(studentId)
  const enrollment = useEnrollmentFindAll({
    studentId,
    status: "active",
    limit: 1,
  }).data?.items[0]
  const statement = useInvoiceStatement(studentId)

  const [amountText, setAmountText] = useState("")
  const [channel, setChannel] = useState<Channel>("cash")
  const [reference, setReference] = useState("")
  const [touched, setTouched] = useState(false)
  // One key per payment: a double tap or a retry after a lost answer is
  // recorded once. A new key only after a payment is saved.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)
  const [receipt, setReceipt] = useState<ReceiptViewDto | null>(null)

  const lines = statement.data ? openLines(statement.data) : []
  const owed = lines.reduce((n, l) => n + l.outstanding, 0)
  const amount = parseMoney(amountText)
  const parts = amount !== null && amount > 0 ? allocate(amount, lines) : null
  const paying = parts ? [...parts.values()].reduce((n, a) => n + a, 0) : 0
  const amountError =
    amountText.trim() === ""
      ? touched
        ? t("amountRequired")
        : null
      : amount === null || amount === 0
        ? t("amountInvalid")
        : parts === null
          ? t("moreThanDue", { amount: f.money(owed) })
          : null

  const collect = useMutation({
    mutationFn: () =>
      paymentCollect(
        {
          studentId,
          channel,
          amount: amount!,
          ...(reference.trim() && { reference: reference.trim() }),
          allocations: [...parts!].map(([invoiceLineId, part]) => ({
            invoiceLineId,
            amount: part,
          })),
        },
        { headers: { "Idempotency-Key": idempotencyKey } }
      ),
    onSuccess: async (saved) => {
      setReceipt(saved)
      setIdempotencyKey(newIdempotencyKey())
      setAmountText("")
      setReference("")
      setTouched(false)
      await invalidateApi(
        queryClient,
        "/api/invoices",
        "/api/payments",
        "/api/fees"
      )
    },
    onError: (error) => {
      if (isApiError(error) && STALE.has(error.code)) {
        void statement.refetch()
      }
    },
  })
  const collectError = !collect.error
    ? null
    : isApiError(collect.error) && STALE.has(collect.error.code)
      ? t("duesChanged")
      : ta(apiErrorMessage(collect.error))

  const name = student.data?.fullName ?? ""
  const header = (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="text-lg font-semibold">
        {student.data ? (
          <Link href={`/app/students/${studentId}`} className="hover:underline">
            {name}
          </Link>
        ) : (
          <Skeleton className="inline-block h-6 w-40" />
        )}
      </h2>
      <span className="text-sm text-muted-foreground">
        {[
          student.data?.admissionNumber,
          enrollment &&
            t("placement", {
              className: enrollment.section?.schoolClass?.name ?? "",
              section: enrollment.section?.name ?? "",
            }),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </div>
  )

  if (receipt) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <ReceiptDone
          receipt={receipt}
          owedNow={statement.isFetching ? null : owed}
          onAgain={() => {
            collect.reset()
            setReceipt(null)
          }}
          onNext={onNext}
        />
      </div>
    )
  }

  const submit = () => {
    setTouched(true)
    if (amountError || amount === null || !parts?.size) return
    collect.mutate()
  }

  return (
    <div className="flex flex-col gap-4">
      {header}
      {statement.isPending ? (
        <Skeleton className="h-48" />
      ) : statement.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(statement.error))}
        </p>
      ) : lines.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("nothingDue", { name })}
        </p>
      ) : (
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <Table>
            <caption className="sr-only">{t("duesCaption", { name })}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("fee")}</TableHead>
                <TableHead>{t("dueDate")}</TableHead>
                <TableHead className="text-right">{t("owed")}</TableHead>
                <TableHead className="text-right">{t("thisPayment")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line) => {
                const part = parts?.get(line.lineId) ?? 0
                return (
                  <TableRow key={line.lineId}>
                    <TableCell>
                      <span className="flex flex-col">
                        <span>{line.description}</span>
                        <span className="text-sm text-muted-foreground">
                          {f.month(line.period)} · {line.invoiceNumber}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-2">
                        {f.date(line.dueDate)}
                        {line.dueDate < today && (
                          <Badge variant="destructive">{t("overdue")}</Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {f.money(line.outstanding)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {part > 0 ? f.money(part) : "–"}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>{t("total")}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {f.money(owed)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {f.money(paying)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              id="collect-amount"
              label={t("amount")}
              error={amountError ?? undefined}
              action={
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => setAmountText(moneyInput(owed))}
                >
                  {t("payAll")}
                </Button>
              }
            >
              <Input
                id="collect-amount"
                inputMode="decimal"
                autoComplete="off"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                onBlur={() => setTouched(true)}
                {...ariaFor("collect-amount", amountError ?? undefined)}
              />
            </FormField>
            <FormField id="collect-channel" label={t("method")}>
              <NativeSelect
                id="collect-channel"
                value={channel}
                onChange={(event) => setChannel(event.target.value as Channel)}
              >
                {CHANNELS.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {t(`channels.${c}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            {channel !== "cash" && (
              <FormField id="collect-reference" label={t("referenceOptional")}>
                <Input
                  id="collect-reference"
                  autoComplete="off"
                  maxLength={80}
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                />
              </FormField>
            )}
          </div>

          <p className="text-sm" aria-live="polite">
            {parts?.size
              ? t("settles", {
                  count: parts.size,
                  left: f.money(owed - paying),
                })
              : t("settlesHint")}
          </p>
          {collectError && (
            <p role="alert" className="text-sm text-destructive">
              {collectError}
            </p>
          )}
          <Button
            type="submit"
            className="self-start"
            disabled={collect.isPending}
          >
            {amount && parts?.size
              ? t("collectAmount", { amount: f.money(amount) })
              : t("collect")}
          </Button>
        </form>
      )}
    </div>
  )
}

/** The saved payment's receipt: what it settled, printing, what's next. */
function ReceiptDone({
  receipt,
  owedNow,
  onAgain,
  onNext,
}: {
  receipt: ReceiptViewDto
  /** Still owed after it (null while the dues reload). */
  owedNow: number | null
  onAgain: () => void
  onNext: () => void
}) {
  const t = useTranslations("fees.collect")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const [paper, setPaper] = useState<(typeof PAPERS)[number]>("80mm")
  const [jobId, setJobId] = useState<string | null>(null)
  const print = useMutation({
    mutationFn: () => receiptPdf(receipt.id, { paper }),
    onSuccess: (job) => setJobId(job.id),
  })
  const payment = receipt.payment

  return (
    <section
      aria-labelledby="receipt-heading"
      className="flex flex-col gap-4 rounded-xl border p-4"
    >
      <div className="flex flex-col gap-1">
        <h3 id="receipt-heading" className="font-medium">
          {t("receiptSaved", { number: receipt.number })}
        </h3>
        {payment && (
          <p className="text-sm text-muted-foreground">
            {t("receiptLine", {
              amount: f.money(payment.amount),
              method: t(`channels.${payment.channel}`),
              when: f.dateTime(receipt.issuedAt),
            })}
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {receipt.allocations.map((a) => (
          <li key={a.id} className="flex justify-between gap-4">
            <span>
              {a.description}
              <span className="text-muted-foreground">
                {" · "}
                {f.month(a.period)}
              </span>
            </span>
            <span className="tabular-nums">{f.money(a.amount)}</span>
          </li>
        ))}
      </ul>
      {owedNow !== null && (
        <p className="text-sm">
          {owedNow > 0
            ? t("stillOwes", { amount: f.money(owedNow) })
            : t("allPaid")}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <FormField id="receipt-paper" label={t("paper")}>
          <NativeSelect
            id="receipt-paper"
            value={paper}
            onChange={(event) => {
              setJobId(null)
              setPaper(event.target.value as (typeof PAPERS)[number])
            }}
          >
            {PAPERS.map((p) => (
              <NativeSelectOption key={p} value={p}>
                {t(`papers.${p}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <Button disabled={print.isPending} onClick={() => print.mutate()}>
          <PrinterIcon data-icon="inline-start" />
          {t("print")}
        </Button>
      </div>
      {print.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(print.error))}
        </p>
      )}
      {jobId && <JobProgress jobId={jobId} label={t("makingReceipt")} />}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        {owedNow !== null && owedNow > 0 && (
          <Button variant="outline" onClick={onAgain}>
            <RotateCcwIcon data-icon="inline-start" />
            {t("collectMore")}
          </Button>
        )}
        <Button variant="outline" onClick={onNext}>
          <UserRoundSearchIcon data-icon="inline-start" />
          {t("nextStudent")}
        </Button>
      </div>
    </section>
  )
}
