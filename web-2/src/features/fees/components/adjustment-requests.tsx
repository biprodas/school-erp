"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { useWatch } from "react-hook-form"

import type {
  AdjustmentListItemDto,
  DiscountType,
  InvoiceLineViewDto,
  InvoiceViewDto,
  StudentDiscountListItemDto,
} from "~/api/generated/model"
import {
  adjustmentRequest,
  studentDiscountRequest,
  useAdjustmentFindAll,
  useDiscountTypeFindAll,
} from "~/api/generated/tenant-fees"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { invalidateApi } from "~/lib/api/invalidate"
import { parseMoney, parsePercent } from "~/lib/money"

import {
  ADJUSTMENT_TYPES,
  adjustmentSchema,
  LEDGER_ACCOUNTS,
  studentDiscountSchema,
  type AdjustmentForm,
  type StudentDiscountForm,
} from "../schemas"

export const APPROVAL_VARIANT = {
  pending: "outline",
  approved: "default",
  rejected: "destructive",
} as const

/** Everything that changes once a request is made or decided. */
export const refreshApprovals = (
  queryClient: ReturnType<typeof useQueryClient>
) =>
  invalidateApi(
    queryClient,
    "/api/fee-adjustments",
    "/api/student-discounts",
    "/api/fee-approvals",
    "/api/invoices",
    "/api/fees",
    "/api/ledger"
  )

/** A line's name: its fee head, or what was typed for an ad hoc line. */
const lineName = (line: InvoiceLineViewDto) =>
  line.feeHead?.name ?? line.description

/**
 * The most a request may be for on a line, as the API checks it: what it
 * still owes for a waiver or lowering correction, what was paid and not
 * yet refunded (within what it was billed) for a refund; a raising
 * correction has no limit here.
 */
export function adjustmentLimit(
  line: Pick<
    InvoiceLineViewDto,
    "outstanding" | "allocated" | "refunded" | "net" | "adjusted"
  >,
  type: AdjustmentForm["type"],
  direction: AdjustmentForm["direction"]
): number | null {
  if (type === "refund") {
    return Math.max(
      Math.min(line.allocated - line.refunded, line.net - line.adjusted),
      0
    )
  }
  if (type === "correction" && direction === "raise") return null
  return Math.max(line.outstanding, 0)
}

/** How an adjustment changes the bill, in a few words. */
export function useAdjustmentEffect() {
  const t = useTranslations("fees.adjustments")
  const f = useSchoolFormat()
  return (a: Pick<AdjustmentListItemDto, "type" | "amount" | "paidFrom">) =>
    a.type === "refund"
      ? t("effect.refund", {
          amount: f.money(a.amount),
          account: t(`accounts.${a.paidFrom ?? "cash"}`),
        })
      : a.amount < 0
        ? t("effect.raise", { amount: f.money(-a.amount) })
        : t("effect.lower", { amount: f.money(a.amount) })
}

const adjustmentValues = (lineId: string): AdjustmentForm => ({
  invoiceLineId: lineId,
  type: "waiver",
  direction: "lower",
  amount: "",
  paidFrom: "cash",
  reason: "",
})

/**
 * Asks for a waiver, correction or refund on one line of an invoice
 * (`fees:adjust`). Nothing changes until someone with
 * `fees:approve_waiver` approves it.
 */
export function AdjustmentRequestSheet({
  open,
  onOpenChange,
  invoice,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: InvoiceViewDto
}) {
  const t = useTranslations("fees.adjustments")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const lines = (invoice.lines ?? []).filter((l) => !l.cancelled)
  const first = lines[0]?.id ?? ""
  const sheet = useMutationForm({
    schema: adjustmentSchema,
    defaultValues: adjustmentValues(first),
    submit: (values) => {
      const amount = parseMoney(values.amount)!
      return adjustmentRequest({
        type: values.type,
        invoiceLineId: values.invoiceLineId,
        amount:
          values.type === "correction" && values.direction === "raise"
            ? -amount
            : amount,
        ...(values.type === "refund" && { paidFrom: values.paidFrom }),
        reason: values.reason,
      })
    },
    messages: { INVALID_ADJUSTMENT: t("tooMuch") },
    onSuccess: async () => {
      await refreshApprovals(queryClient)
      toast.add({
        title: t("requested"),
        description: t("requestedDescription"),
        type: "success",
        timeout: 5000,
      })
      onOpenChange(false)
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(adjustmentValues(first))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, first])
  const { control, register } = sheet.form
  const [lineId, type, direction] = useWatch({
    control,
    name: ["invoiceLineId", "type", "direction"],
  })
  const line = lines.find((l) => l.id === lineId)
  const limit = line ? adjustmentLimit(line, type, direction) : null

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("requestTitle", { number: invoice.number })}
      description={t("requestDescription")}
      form={sheet}
      submitLabel={t("request")}
    >
      <FormField
        id="adjustment-line"
        label={t("line")}
        error={sheet.errorOf("invoiceLineId")}
      >
        <NativeSelect id="adjustment-line" {...register("invoiceLineId")}>
          {lines.map((l) => (
            <NativeSelectOption key={l.id} value={l.id}>
              {t("lineOption", {
                name: lineName(l),
                owed: f.money(l.outstanding),
              })}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="adjustment-type" label={t("type")}>
        <NativeSelect id="adjustment-type" {...register("type")}>
          {ADJUSTMENT_TYPES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`types.${value}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <p className="-mt-2 text-sm text-muted-foreground">
        {t(`typeHints.${type}`)}
      </p>
      {type === "correction" && (
        <FormField id="adjustment-direction" label={t("direction")}>
          <NativeSelect id="adjustment-direction" {...register("direction")}>
            <NativeSelectOption value="lower">{t("lower")}</NativeSelectOption>
            <NativeSelectOption value="raise">{t("raise")}</NativeSelectOption>
          </NativeSelect>
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="adjustment-amount"
          label={t("amount")}
          error={sheet.errorOf("amount")}
        >
          <Input
            id="adjustment-amount"
            inputMode="decimal"
            autoComplete="off"
            aria-describedby={
              limit !== null && !sheet.errorOf("amount")
                ? "adjustment-limit"
                : undefined
            }
            {...register("amount")}
            {...ariaFor("adjustment-amount", sheet.errorOf("amount"))}
          />
        </FormField>
        {type === "refund" && (
          <FormField id="adjustment-account" label={t("paidFrom")}>
            <NativeSelect id="adjustment-account" {...register("paidFrom")}>
              {LEDGER_ACCOUNTS.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {t(`accounts.${value}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        )}
      </div>
      {limit !== null && (
        <p
          id="adjustment-limit"
          className="-mt-2 text-sm text-muted-foreground"
        >
          {limit > 0
            ? t("upTo", { amount: f.money(limit) })
            : t(type === "refund" ? "nothingToRefund" : "nothingOwed")}
        </p>
      )}
      <FormField
        id="adjustment-reason"
        label={t("reason")}
        error={sheet.errorOf("reason")}
      >
        <Textarea
          id="adjustment-reason"
          rows={3}
          maxLength={500}
          {...register("reason")}
          {...ariaFor("adjustment-reason", sheet.errorOf("reason"))}
        />
      </FormField>
    </FormSheet>
  )
}

/**
 * The adjustments asked for on one invoice, newest first, with how each
 * changes it and where it stands.
 */
export function InvoiceAdjustments({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations("fees.adjustments")
  const f = useSchoolFormat()
  const effect = useAdjustmentEffect()
  const query = useAdjustmentFindAll({ invoiceId, limit: 100 })
  const items = query.data?.items ?? []
  if (items.length === 0) return null

  return (
    <section
      aria-labelledby="invoice-adjustments"
      className="flex flex-col gap-2"
    >
      <h3 id="invoice-adjustments" className="text-sm font-medium">
        {t("title")}
      </h3>
      <ul className="flex flex-col divide-y rounded-lg border text-sm">
        {items.map((a) => (
          <li key={a.id} className="flex flex-col gap-1 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {t(`types.${a.type}`)}
                {a.invoiceLine && (
                  <span className="font-normal text-muted-foreground">
                    {" · "}
                    {a.invoiceLine.description}
                  </span>
                )}
              </span>
              <Badge variant={APPROVAL_VARIANT[a.status]}>
                {t(`statuses.${a.status}`)}
              </Badge>
            </div>
            <span>{effect(a)}</span>
            <span className="text-muted-foreground">{a.reason}</span>
            <span className="text-muted-foreground">
              {t("askedBy", {
                name: a.requestedByName ?? "–",
                date: f.dateTime(a.createdAt),
              })}
            </span>
            {a.decisionNote && (
              <span className="text-muted-foreground">
                {t("note", { note: a.decisionNote })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A discount type's value for display: "25%" or "৳500.00". */
export function useDiscountValue() {
  const f = useSchoolFormat()
  return (
    type: Pick<DiscountType, "kind" | "value"> | undefined,
    override: number | null
  ) => {
    if (!type) return "–"
    const value = override ?? type.value
    return type.kind === "percent" ? f.percent(value / 100) : f.money(value)
  }
}

/** "Jan 2027 onwards" or "Jan–Jun 2027", from `YYYY-MM` months. */
export function useDiscountPeriod() {
  const t = useTranslations("fees.discounts")
  const f = useSchoolFormat()
  return (d: Pick<StudentDiscountListItemDto, "fromPeriod" | "toPeriod">) =>
    d.toPeriod
      ? t("between", { from: f.month(d.fromPeriod), to: f.month(d.toPeriod) })
      : t("onwards", { from: f.month(d.fromPeriod) })
}

const discountValues = (
  fromPeriod: string,
  type?: DiscountType
): StudentDiscountForm => ({
  discountTypeId: type?.id ?? "",
  kind: (type?.kind as StudentDiscountForm["kind"]) ?? "percent",
  value: "",
  fromPeriod,
  toPeriod: "",
  reason: "",
})

/**
 * Asks for a discount for one student (`fees:adjust`): a discount type
 * from a month, optionally to a month and with this student's own value.
 * Once approved it applies to invoices billed from then on.
 */
export function DiscountRequestSheet({
  open,
  onOpenChange,
  studentId,
  studentName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  studentName: string
}) {
  const t = useTranslations("fees.discounts")
  const queryClient = useQueryClient()
  const value = useDiscountValue()
  const types = (
    useDiscountTypeFindAll({ query: { enabled: open } }).data ?? []
  ).filter((d) => d.isActive)
  const thisMonth = useSchoolToday().slice(0, 7)
  const sheet = useMutationForm({
    schema: studentDiscountSchema,
    defaultValues: discountValues(thisMonth, types[0]),
    submit: (values) =>
      studentDiscountRequest({
        studentId,
        discountTypeId: values.discountTypeId,
        ...(values.value && {
          valueOverride:
            values.kind === "percent"
              ? parsePercent(values.value)!
              : parseMoney(values.value)!,
        }),
        fromPeriod: values.fromPeriod,
        ...(values.toPeriod && { toPeriod: values.toPeriod }),
        ...(values.reason && { reason: values.reason }),
      }),
    messages: {
      DISCOUNT_TYPE_INACTIVE: t("inactive"),
      INVALID_PERIOD_RANGE: t("endBeforeStart"),
    },
    onSuccess: async () => {
      await refreshApprovals(queryClient)
      toast.add({
        title: t("requested"),
        description: t("requestedDescription"),
        type: "success",
        timeout: 5000,
      })
      onOpenChange(false)
    },
  })
  const { discard } = sheet
  const firstType = types[0]?.id
  useEffect(() => {
    if (open) discard(discountValues(thisMonth, types[0]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, firstType])
  const { control, register, setValue } = sheet.form
  const typeId = useWatch({ control, name: "discountTypeId" })
  const chosen = types.find((d) => d.id === typeId)
  const chosenKind = chosen?.kind
  useEffect(() => {
    if (chosenKind) setValue("kind", chosenKind as StudentDiscountForm["kind"])
  }, [chosenKind, setValue])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("requestTitle", { name: studentName })}
      description={t("requestDescription")}
      form={sheet}
      submitLabel={t("request")}
    >
      {types.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noTypes")}</p>
      ) : (
        <FormField
          id="discount-type"
          label={t("type")}
          error={sheet.errorOf("discountTypeId")}
        >
          <NativeSelect id="discount-type" {...register("discountTypeId")}>
            {types.map((d) => (
              <NativeSelectOption key={d.id} value={d.id}>
                {t("typeOption", {
                  name: d.name,
                  value: value(d, null),
                })}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <FormField
        id="discount-value"
        label={
          chosen?.kind === "fixed" ? t("ownFixedValue") : t("ownPercentValue")
        }
        error={sheet.errorOf("value")}
      >
        <Input
          id="discount-value"
          inputMode="decimal"
          autoComplete="off"
          placeholder={chosen ? value(chosen, null) : undefined}
          {...register("value")}
          {...ariaFor("discount-value", sheet.errorOf("value"))}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="discount-from"
          label={t("from")}
          error={sheet.errorOf("fromPeriod")}
        >
          <Input
            id="discount-from"
            type="month"
            {...register("fromPeriod")}
            {...ariaFor("discount-from", sheet.errorOf("fromPeriod"))}
          />
        </FormField>
        <FormField
          id="discount-to"
          label={t("toOptional")}
          error={sheet.errorOf("toPeriod")}
        >
          <Input
            id="discount-to"
            type="month"
            {...register("toPeriod")}
            {...ariaFor("discount-to", sheet.errorOf("toPeriod"))}
          />
        </FormField>
      </div>
      <FormField
        id="discount-reason"
        label={t("reasonOptional")}
        error={sheet.errorOf("reason")}
      >
        <Textarea
          id="discount-reason"
          rows={3}
          maxLength={500}
          {...register("reason")}
          {...ariaFor("discount-reason", sheet.errorOf("reason"))}
        />
      </FormField>
      <p className="text-sm text-muted-foreground">{t("appliesLater")}</p>
    </FormSheet>
  )
}
