"use client"

import { useQueryClient } from "@tanstack/react-query"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller, useFieldArray, useWatch } from "react-hook-form"

import type {
  DiscountType,
  FeeHead,
  FeeStructure,
  LateFineRule,
} from "~/api/generated/model"
import {
  discountTypeCreate,
  discountTypeUpdate,
  feeHeadCreate,
  feeHeadUpdate,
  feeStructureCreate,
  feeStructureUpdate,
  lateFineRuleCreate,
  lateFineRuleUpdate,
} from "~/api/generated/tenant-fees"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { ClassPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { moneyInput, parseMoney, parsePercent, percentInput } from "~/lib/money"

import {
  DISCOUNT_CODES,
  DISCOUNT_KINDS,
  discountTypeSchema,
  FEE_FREQUENCIES,
  feeHeadSchema,
  feeStructureSchema,
  FINE_KINDS,
  lateFineSchema,
  type DiscountTypeForm,
  type FeeHeadForm,
  type FeeStructureForm,
  type LateFineForm,
} from "../schemas"

type SheetProps<T> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The row to edit; `null` adds one. */
  item: T | null
}

/** Shows a saved toast, refreshes `paths` and closes the sheet. */
function useSaved(onOpenChange: (open: boolean) => void, ...paths: string[]) {
  const t = useTranslations("fees.setup")
  const queryClient = useQueryClient()
  return async (editing: boolean) => {
    await invalidateApi(queryClient, ...paths)
    toast.add({
      title: editing ? t("saved") : t("added"),
      type: "success",
      timeout: 4000,
    })
    onOpenChange(false)
  }
}

/** A head's name in the viewer's language. */
export const headName = (head: FeeHead | undefined, bn: boolean) =>
  head ? (bn && head.nameBn) || head.name : "–"

function ActiveSwitch({
  checked,
  onChange,
  hint,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  hint: string
}) {
  const t = useTranslations("fees.setup")
  return (
    <label className="flex items-start justify-between gap-4 text-sm">
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{t("inUse")}</span>
        <span className="text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

// --- Fee heads ---------------------------------------------------------------

const headValues = (head: FeeHead | null): FeeHeadForm => ({
  name: head?.name ?? "",
  nameBn: head?.nameBn ?? "",
  frequency: (head?.frequency as FeeHeadForm["frequency"]) ?? "monthly",
  sortOrder: head ? String(head.sortOrder) : "",
  isActive: head?.isActive ?? true,
})

/** Adds or edits a fee head: Tuition (monthly), Admission (one time). */
export function FeeHeadSheet({
  open,
  onOpenChange,
  item,
}: SheetProps<FeeHead>) {
  const t = useTranslations("fees.setup")
  const saved = useSaved(onOpenChange, "/api/fee-heads", "/api/fee-structures")
  const sheet = useMutationForm({
    schema: feeHeadSchema,
    defaultValues: headValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        nameBn: values.nameBn || null,
        frequency: values.frequency,
        isActive: values.isActive,
        ...(values.sortOrder !== "" && { sortOrder: Number(values.sortOrder) }),
      }
      return item ? feeHeadUpdate(item.id, body) : feeHeadCreate(body)
    },
    messages: { FEE_HEAD_EXISTS: t("headExists") },
    onSuccess: () => saved(item !== null),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(headValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])

  const field = (name: "name" | "nameBn" | "sortOrder" | "frequency") => ({
    ...sheet.form.register(name),
    ...ariaFor(`head-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editHead", { name: item.name }) : t("addHead")}
      description={t("headDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField id="head-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="head-name"
          autoComplete="off"
          placeholder={t("headPlaceholder")}
          {...field("name")}
        />
      </FormField>
      <FormField
        id="head-nameBn"
        label={t("nameBnOptional")}
        error={sheet.errorOf("nameBn")}
      >
        <Input
          id="head-nameBn"
          lang="bn"
          autoComplete="off"
          {...field("nameBn")}
        />
      </FormField>
      <FormField
        id="head-frequency"
        label={t("frequency")}
        error={sheet.errorOf("frequency")}
      >
        <NativeSelect id="head-frequency" {...field("frequency")}>
          {FEE_FREQUENCIES.map((f) => (
            <NativeSelectOption key={f} value={f}>
              {t(`frequencies.${f}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="head-sortOrder"
        label={t("orderOptional")}
        error={sheet.errorOf("sortOrder")}
      >
        <Input
          id="head-sortOrder"
          inputMode="numeric"
          autoComplete="off"
          {...field("sortOrder")}
        />
      </FormField>
      <Controller
        control={sheet.form.control}
        name="isActive"
        render={({ field: f }) => (
          <ActiveSwitch
            checked={f.value}
            onChange={f.onChange}
            hint={t("headActiveHint")}
          />
        )}
      />
    </FormSheet>
  )
}

// --- Fee structures ----------------------------------------------------------

const structureValues = (
  structure: FeeStructure | null,
  classId: string | null
): FeeStructureForm => ({
  name: structure?.name ?? "",
  classId: structure?.classId ?? classId ?? "",
  effectiveFrom: structure?.effectiveFrom ?? "",
  effectiveTo: structure?.effectiveTo ?? "",
  items: structure?.items?.length
    ? structure.items.map((i) => ({
        feeHeadId: i.feeHeadId,
        amount: moneyInput(i.amount),
        dueDay: i.dueDay ? String(i.dueDay) : "",
        months: i.months,
      }))
    : [{ feeHeadId: "", amount: "", dueDay: "", months: null }],
})

/**
 * Adds or edits a class's fees for a session: an amount for each head.
 * Dates default to the whole session; a due day overrides the school's.
 */
export function FeeStructureSheet({
  open,
  onOpenChange,
  item,
  academicYearId,
  classId,
  heads,
}: SheetProps<FeeStructure> & {
  academicYearId: string
  /** The class filter on the page, to start a new structure with. */
  classId: string | null
  heads: FeeHead[]
}) {
  const t = useTranslations("fees.setup")
  const bn = useLocale() === "bn"
  const saved = useSaved(onOpenChange, "/api/fee-structures")
  const sheet = useMutationForm({
    schema: feeStructureSchema,
    defaultValues: structureValues(item, classId),
    submit: (values) => {
      const items = values.items.map((i) => ({
        feeHeadId: i.feeHeadId,
        amount: parseMoney(i.amount)!,
        dueDay: i.dueDay ? Number(i.dueDay) : null,
        ...(i.months && { months: i.months }),
      }))
      const dates = {
        ...(values.effectiveFrom && { effectiveFrom: values.effectiveFrom }),
        effectiveTo: values.effectiveTo || null,
      }
      return item
        ? feeStructureUpdate(item.id, { name: values.name, ...dates, items })
        : feeStructureCreate({
            name: values.name,
            academicYearId,
            classId: values.classId,
            ...dates,
            items,
          })
    },
    messages: {
      DUPLICATE_FEE_HEAD: t("headRepeated"),
      DATE_OUTSIDE_SESSION: t("outsideSession"),
      INVALID_DATE_RANGE: t("endBeforeStart"),
    },
    onSuccess: () => saved(item !== null),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(structureValues(item, classId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])

  const { control, register } = sheet.form
  const items = useFieldArray({ control, name: "items" })
  const watched = useWatch({ control, name: "items" })
  const total = (watched ?? []).reduce(
    (sum, i) => sum + (parseMoney(i?.amount ?? "") ?? 0),
    0
  )
  const usable = heads.filter((h) => h.isActive)

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editStructure", { name: item.name }) : t("addStructure")}
      description={t("structureDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField
        id="structure-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="structure-name"
          autoComplete="off"
          placeholder={t("structurePlaceholder")}
          {...register("name")}
          {...ariaFor("structure-name", sheet.errorOf("name"))}
        />
      </FormField>
      {!item && (
        <Controller
          control={control}
          name="classId"
          render={({ field }) => (
            <ClassPicker
              label={t("class")}
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? "")}
              error={sheet.errorOf("classId")}
            />
          )}
        />
      )}
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="structure-from"
          label={t("fromOptional")}
          error={sheet.errorOf("effectiveFrom")}
        >
          <Input
            id="structure-from"
            type="date"
            {...register("effectiveFrom")}
          />
        </FormField>
        <FormField
          id="structure-to"
          label={t("toOptional")}
          error={sheet.errorOf("effectiveTo")}
        >
          <Input
            id="structure-to"
            type="date"
            {...register("effectiveTo")}
            {...ariaFor("structure-to", sheet.errorOf("effectiveTo"))}
          />
        </FormField>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">{t("amounts")}</legend>
        {items.fields.map((row, index) => {
          const err = (name: "feeHeadId" | "amount" | "dueDay") =>
            sheet.errorOf(`items.${index}.${name}`)
          return (
            <div
              key={row.id}
              className="grid grid-cols-[1fr_7rem_auto] items-start gap-2"
            >
              <FormField
                id={`item-${index}-head`}
                label={t("head")}
                error={err("feeHeadId")}
              >
                <NativeSelect
                  id={`item-${index}-head`}
                  {...register(`items.${index}.feeHeadId`)}
                  {...ariaFor(`item-${index}-head`, err("feeHeadId"))}
                >
                  <NativeSelectOption value="">
                    {t("chooseHead")}
                  </NativeSelectOption>
                  {usable.map((h) => (
                    <NativeSelectOption key={h.id} value={h.id}>
                      {headName(h, bn)} · {t(`frequencies.${h.frequency}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField
                id={`item-${index}-amount`}
                label={t("amount")}
                error={err("amount")}
              >
                <Input
                  id={`item-${index}-amount`}
                  inputMode="decimal"
                  autoComplete="off"
                  {...register(`items.${index}.amount`)}
                  {...ariaFor(`item-${index}-amount`, err("amount"))}
                />
              </FormField>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mt-6"
                aria-label={t("removeLine", { n: index + 1 })}
                disabled={items.fields.length === 1}
                onClick={() => items.remove(index)}
              >
                <Trash2Icon />
              </Button>
              <div className="col-span-2">
                <FormField
                  id={`item-${index}-due`}
                  label={t("dueDayOptional")}
                  error={err("dueDay")}
                >
                  <Input
                    id={`item-${index}-due`}
                    inputMode="numeric"
                    autoComplete="off"
                    className="w-24"
                    {...register(`items.${index}.dueDay`)}
                    {...ariaFor(`item-${index}-due`, err("dueDay"))}
                  />
                </FormField>
              </div>
            </div>
          )
        })}
        {sheet.errorOf("items") && (
          <p role="alert" className="text-sm text-destructive">
            {sheet.errorOf("items")}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={items.fields.length >= 50}
            onClick={() =>
              items.append({
                feeHeadId: "",
                amount: "",
                dueDay: "",
                months: null,
              })
            }
          >
            <PlusIcon data-icon="inline-start" />
            {t("addLine")}
          </Button>
          <TotalLine minor={total} />
        </div>
      </fieldset>
    </FormSheet>
  )
}

function TotalLine({ minor }: { minor: number }) {
  const t = useTranslations("fees.setup")
  const f = useSchoolFormat()
  return (
    <p className="text-sm tabular-nums" aria-live="polite">
      {t("total", { amount: f.money(minor) })}
    </p>
  )
}

// --- Discount types ----------------------------------------------------------

const discountValues = (d: DiscountType | null): DiscountTypeForm => ({
  name: d?.name ?? "",
  code: (d?.code as DiscountTypeForm["code"]) ?? "custom",
  kind: (d?.kind as DiscountTypeForm["kind"]) ?? "percent",
  value: d
    ? d.kind === "percent"
      ? percentInput(d.value)
      : moneyInput(d.value)
    : "",
  appliesToHeadIds: d?.appliesToHeadIds ?? [],
  isActive: d?.isActive ?? true,
})

/** Adds or edits a discount type: Sibling 10%, Staff child ৳500. */
export function DiscountTypeSheet({
  open,
  onOpenChange,
  item,
  heads,
}: SheetProps<DiscountType> & { heads: FeeHead[] }) {
  const t = useTranslations("fees.setup")
  const bn = useLocale() === "bn"
  const saved = useSaved(onOpenChange, "/api/discount-types")
  const sheet = useMutationForm({
    schema: discountTypeSchema,
    defaultValues: discountValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        code: values.code,
        kind: values.kind,
        value:
          values.kind === "percent"
            ? parsePercent(values.value)!
            : parseMoney(values.value)!,
        appliesToHeadIds: values.appliesToHeadIds,
        isActive: values.isActive,
      }
      return item ? discountTypeUpdate(item.id, body) : discountTypeCreate(body)
    },
    messages: { INVALID_DISCOUNT: t("percentTooHigh") },
    onSuccess: () => saved(item !== null),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(discountValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])
  const { control, register } = sheet.form
  const kind = useWatch({ control, name: "kind" })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editDiscount", { name: item.name }) : t("addDiscount")}
      description={t("discountDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField
        id="discount-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="discount-name"
          autoComplete="off"
          placeholder={t("discountPlaceholder")}
          {...register("name")}
          {...ariaFor("discount-name", sheet.errorOf("name"))}
        />
      </FormField>
      <FormField id="discount-code" label={t("discountCode")}>
        <NativeSelect id="discount-code" {...register("code")}>
          {DISCOUNT_CODES.map((c) => (
            <NativeSelectOption key={c} value={c}>
              {t(`codes.${c}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="discount-kind" label={t("discountKind")}>
          <NativeSelect id="discount-kind" {...register("kind")}>
            {DISCOUNT_KINDS.map((k) => (
              <NativeSelectOption key={k} value={k}>
                {t(`kinds.${k}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          id="discount-value"
          label={kind === "percent" ? t("percentValue") : t("fixedValue")}
          error={sheet.errorOf("value")}
        >
          <Input
            id="discount-value"
            inputMode="decimal"
            autoComplete="off"
            {...register("value")}
            {...ariaFor("discount-value", sheet.errorOf("value"))}
          />
        </FormField>
      </div>
      <Controller
        control={control}
        name="appliesToHeadIds"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">
              {t("appliesTo")}
            </legend>
            <p className="text-sm text-muted-foreground">
              {t("appliesToHint")}
            </p>
            {heads.map((h) => (
              <label key={h.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={field.value.includes(h.id)}
                  onCheckedChange={(checked) =>
                    field.onChange(
                      checked
                        ? [...field.value, h.id]
                        : field.value.filter((id) => id !== h.id)
                    )
                  }
                />
                {headName(h, bn)}
              </label>
            ))}
          </fieldset>
        )}
      />
      <Controller
        control={control}
        name="isActive"
        render={({ field }) => (
          <ActiveSwitch
            checked={field.value}
            onChange={field.onChange}
            hint={t("discountActiveHint")}
          />
        )}
      />
    </FormSheet>
  )
}

// --- Late fines --------------------------------------------------------------

const fineValues = (r: LateFineRule | null): LateFineForm => ({
  name: r?.name ?? "",
  feeHeadId: r?.feeHeadId ?? "",
  kind: (r?.kind as LateFineForm["kind"]) ?? "fixed",
  amount: moneyInput(r?.amount),
  graceDays: r?.graceDays != null ? String(r.graceDays) : "",
  maxAmount: moneyInput(r?.maxAmount),
  isActive: r?.isActive ?? true,
})

/**
 * Adds or edits a late fine: an amount once, or per day up to a cap,
 * after the grace days (the school's when left empty).
 */
export function LateFineSheet({
  open,
  onOpenChange,
  item,
  heads,
}: SheetProps<LateFineRule> & { heads: FeeHead[] }) {
  const t = useTranslations("fees.setup")
  const bn = useLocale() === "bn"
  const saved = useSaved(onOpenChange, "/api/late-fine-rules")
  const sheet = useMutationForm({
    schema: lateFineSchema,
    defaultValues: fineValues(item),
    submit: (values) => {
      const body = {
        name: values.name,
        feeHeadId: values.feeHeadId || null,
        kind: values.kind,
        amount: parseMoney(values.amount)!,
        graceDays: values.graceDays === "" ? null : Number(values.graceDays),
        maxAmount:
          values.kind === "per_day" && values.maxAmount
            ? parseMoney(values.maxAmount)
            : null,
        isActive: values.isActive,
      }
      return item ? lateFineRuleUpdate(item.id, body) : lateFineRuleCreate(body)
    },
    onSuccess: () => saved(item !== null),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(fineValues(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item])
  const { control, register } = sheet.form
  const kind = useWatch({ control, name: "kind" })
  const field = (name: "name" | "amount" | "graceDays" | "maxAmount") => ({
    ...register(name),
    ...ariaFor(`fine-${name}`, sheet.errorOf(name)),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={item ? t("editFine", { name: item.name }) : t("addFine")}
      description={t("fineDescription")}
      form={sheet}
      submitLabel={item ? t("save") : t("add")}
    >
      <FormField id="fine-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="fine-name"
          autoComplete="off"
          placeholder={t("finePlaceholder")}
          {...field("name")}
        />
      </FormField>
      <FormField id="fine-head" label={t("fineHead")}>
        <NativeSelect id="fine-head" {...register("feeHeadId")}>
          <NativeSelectOption value="">{t("wholeInvoice")}</NativeSelectOption>
          {heads.map((h) => (
            <NativeSelectOption key={h.id} value={h.id}>
              {headName(h, bn)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="fine-kind" label={t("fineKind")}>
          <NativeSelect id="fine-kind" {...register("kind")}>
            {FINE_KINDS.map((k) => (
              <NativeSelectOption key={k} value={k}>
                {t(`fineKinds.${k}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          id="fine-amount"
          label={kind === "per_day" ? t("amountPerDay") : t("amount")}
          error={sheet.errorOf("amount")}
        >
          <Input
            id="fine-amount"
            inputMode="decimal"
            autoComplete="off"
            {...field("amount")}
          />
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="fine-graceDays"
          label={t("graceOptional")}
          error={sheet.errorOf("graceDays")}
        >
          <Input
            id="fine-graceDays"
            inputMode="numeric"
            autoComplete="off"
            {...field("graceDays")}
          />
        </FormField>
        {kind === "per_day" && (
          <FormField
            id="fine-maxAmount"
            label={t("capOptional")}
            error={sheet.errorOf("maxAmount")}
          >
            <Input
              id="fine-maxAmount"
              inputMode="decimal"
              autoComplete="off"
              {...field("maxAmount")}
            />
          </FormField>
        )}
      </div>
      <Controller
        control={control}
        name="isActive"
        render={({ field: f }) => (
          <ActiveSwitch
            checked={f.value}
            onChange={f.onChange}
            hint={t("fineActiveHint")}
          />
        )}
      />
    </FormSheet>
  )
}
