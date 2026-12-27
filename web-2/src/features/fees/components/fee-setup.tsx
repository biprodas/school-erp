"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PencilIcon, PlusIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { useEffect, useState, type ReactNode } from "react"
import { Controller } from "react-hook-form"

import type {
  DiscountType,
  FeeHead,
  FeeStructure,
  LateFineRule,
} from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  feeHeadRemove,
  feeStructureRemove,
  lateFineRuleRemove,
  useDiscountTypeFindAll,
  useFeeHeadFindAll,
  useFeeStructureFindAll,
  useLateFineRuleFindAll,
} from "~/api/generated/tenant-fees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { SubmitButton } from "~/components/forms/submit-button"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { Switch } from "~/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { ClassPicker, SessionPicker } from "~/features/pickers/pickers"
import {
  schoolSettingsQuery,
  settingsKeys,
  updateFeeSettings,
  type FeeSettings,
} from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  feeSettingsSchema,
  reminderDays,
  type FeeSettingsForm,
} from "../schemas"
import {
  DiscountTypeSheet,
  FeeHeadSheet,
  FeeStructureSheet,
  headName,
  LateFineSheet,
} from "./fee-setup-sheets"

const TABS = ["heads", "structures", "discounts", "fines", "billing"] as const
type Tab = (typeof TABS)[number]

/**
 * `/app/fees/setup` (PRD 6.10): what the school charges. Fee heads, each
 * class's amounts per session, discount types, late fines, and the days
 * invoices are made and fall due. Reading needs `fees:read`, changing
 * `fees:setup`; the billing days are school settings (`settings:*`).
 */
export function FeeSetup() {
  const t = useTranslations("fees.setup")
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("heads")
  )

  if (!can("fees:read")) return <NoAccess />
  const tabs = TABS.filter((name) => name !== "billing" || can("settings:read"))

  return (
    <Tabs value={tab} onValueChange={(value) => void setTab(value as Tab)}>
      <TabsList
        variant="line"
        aria-label={t("tabsLabel")}
        className="w-full justify-start overflow-x-auto"
      >
        {tabs.map((name) => (
          <TabsTrigger key={name} value={name} className="flex-none">
            {t(`tabs.${name}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="heads" className="pt-4">
        {tab === "heads" && <HeadsTab mayEdit={can("fees:setup")} />}
      </TabsContent>
      <TabsContent value="structures" className="pt-4">
        {tab === "structures" && <StructuresTab mayEdit={can("fees:setup")} />}
      </TabsContent>
      <TabsContent value="discounts" className="pt-4">
        {tab === "discounts" && <DiscountsTab mayEdit={can("fees:setup")} />}
      </TabsContent>
      <TabsContent value="fines" className="pt-4">
        {tab === "fines" && <FinesTab mayEdit={can("fees:setup")} />}
      </TabsContent>
      {tabs.includes("billing") && (
        <TabsContent value="billing" className="pt-4">
          {tab === "billing" && <BillingTab mayEdit={can("settings:update")} />}
        </TabsContent>
      )}
    </Tabs>
  )
}

/** A heading, a hint, an add button, then the loading, error or rows. */
function Block({
  id,
  title,
  hint,
  addLabel,
  onAdd,
  query,
  empty,
  children,
}: {
  id: string
  title: string
  hint: string
  addLabel?: string
  onAdd?: () => void
  query: { isPending: boolean; error: unknown }
  empty: boolean
  children: ReactNode
}) {
  const t = useTranslations("fees.setup")
  const ta = useTranslations("apiErrors")
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={id} className="font-medium">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        {onAdd && (
          <Button onClick={onAdd}>
            <PlusIcon data-icon="inline-start" />
            {addLabel}
          </Button>
        )}
      </div>
      {query.isPending ? (
        <div
          role="status"
          aria-label={t("loading")}
          className="flex flex-col gap-2"
        >
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : query.error ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : empty ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("none")}
        </p>
      ) : (
        children
      )}
    </section>
  )
}

/** Edit and delete for a row, in a menu. */
function RowMenu({
  name,
  onEdit,
  onDelete,
}: {
  name: string
  onEdit: () => void
  onDelete?: () => void
}) {
  const t = useTranslations("fees.setup")
  if (!onDelete) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("editOf", { name })}
        onClick={onEdit}
      >
        <PencilIcon />
      </Button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("actionsFor", { name })}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>{t("edit")}</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          {t("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A delete confirmation that explains a refusal (in use). */
function useDelete<T extends { id: string }>(
  remove: (id: string) => Promise<unknown>,
  paths: string[],
  inUse: string
) {
  const t = useTranslations("fees.setup")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const [target, setTarget] = useState<T | null>(null)
  const mutation = useMutation({
    mutationFn: (item: T) => remove(item.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, ...paths)
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setTarget(null)
    },
  })
  const error = !mutation.error
    ? null
    : isApiError(mutation.error) &&
        mutation.error.code === "FOREIGN_KEY_VIOLATION"
      ? inUse
      : ta(apiErrorMessage(mutation.error))
  return {
    target,
    ask: (item: T) => {
      mutation.reset()
      setTarget(item)
    },
    dialog: (title: string, description: string) => (
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title={title}
        description={description}
        confirmLabel={t("delete")}
        destructive
        pending={mutation.isPending}
        error={error}
        onConfirm={() => {
          if (target) mutation.mutate(target)
        }}
      />
    ),
  }
}

// --- Heads -------------------------------------------------------------------

function HeadsTab({ mayEdit }: { mayEdit: boolean }) {
  const t = useTranslations("fees.setup")
  const bn = useLocale() === "bn"
  const heads = useFeeHeadFindAll()
  const [editing, setEditing] = useState<{ item: FeeHead | null } | null>(null)
  const del = useDelete<FeeHead>(
    feeHeadRemove,
    ["/api/fee-heads"],
    t("headInUse")
  )

  return (
    <>
      <Block
        id="heads-heading"
        title={t("tabs.heads")}
        hint={t("headsHint")}
        addLabel={t("addHead")}
        onAdd={mayEdit ? () => setEditing({ item: null }) : undefined}
        query={heads}
        empty={!heads.data?.length}
      >
        <ul className="divide-y rounded-lg border" aria-label={t("tabs.heads")}>
          {heads.data?.map((h) => (
            <li key={h.id} className="flex items-center gap-3 p-3">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">{headName(h, bn)}</span>
                <Badge variant="secondary">
                  {t(`frequencies.${h.frequency}`)}
                </Badge>
                {!h.isActive && (
                  <Badge variant="outline">{t("notInUse")}</Badge>
                )}
              </span>
              {mayEdit && (
                <RowMenu
                  name={h.name}
                  onEdit={() => setEditing({ item: h })}
                  onDelete={() => del.ask(h)}
                />
              )}
            </li>
          ))}
        </ul>
      </Block>
      <FeeHeadSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.item ?? null}
      />
      {del.dialog(
        t("deleteHeadTitle", { name: del.target?.name ?? "" }),
        t("deleteHeadBody")
      )}
    </>
  )
}

// --- Structures --------------------------------------------------------------

function StructuresTab({ mayEdit }: { mayEdit: boolean }) {
  const t = useTranslations("fees.setup")
  const f = useSchoolFormat()
  const bn = useLocale() === "bn"
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [sessionParam, setSession] = useQueryState("session", parseAsString)
  const [classId, setClass] = useQueryState("class", parseAsString)
  const session = sessionParam ?? current.data?.id ?? null
  const heads = useFeeHeadFindAll()
  const structures = useFeeStructureFindAll(
    { academicYearId: session ?? "", ...(classId && { classId }) },
    { query: { enabled: !!session } }
  )
  const [editing, setEditing] = useState<{ item: FeeStructure | null } | null>(
    null
  )
  const del = useDelete<FeeStructure>(
    feeStructureRemove,
    ["/api/fee-structures"],
    t("structureInUse")
  )
  const headById = new Map(heads.data?.map((h) => [h.id, h]))

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SessionPicker value={session} onChange={(id) => void setSession(id)} />
        <ClassPicker
          value={classId}
          onChange={(id) => void setClass(id)}
          clearable
        />
      </div>
      {!session ? (
        <p className="text-sm text-muted-foreground">{t("pickSession")}</p>
      ) : (
        <Block
          id="structures-heading"
          title={t("tabs.structures")}
          hint={t("structuresHint")}
          addLabel={t("addStructure")}
          onAdd={mayEdit ? () => setEditing({ item: null }) : undefined}
          query={structures}
          empty={!structures.data?.length}
        >
          <ul
            className="grid gap-3 lg:grid-cols-2"
            aria-label={t("tabs.structures")}
          >
            {structures.data?.map((s) => {
              const items = s.items ?? []
              const total = items.reduce((sum, i) => sum + i.amount, 0)
              return (
                <li
                  key={s.id}
                  className="flex flex-col gap-2 rounded-lg border p-4"
                >
                  <div className="flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{s.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {s.schoolClass?.name ?? "–"} ·{" "}
                        {t("dates", {
                          from: f.date(s.effectiveFrom),
                          to: s.effectiveTo
                            ? f.date(s.effectiveTo)
                            : t("sessionEnd"),
                        })}
                      </span>
                    </div>
                    {mayEdit && (
                      <RowMenu
                        name={s.name}
                        onEdit={() => setEditing({ item: s })}
                        onDelete={() => del.ask(s)}
                      />
                    )}
                  </div>
                  <table className="text-sm">
                    <caption className="sr-only">
                      {t("amountsOf", { name: s.name })}
                    </caption>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.id}>
                          <th
                            scope="row"
                            className="py-0.5 text-left font-normal"
                          >
                            {headName(
                              i.feeHead ?? headById.get(i.feeHeadId),
                              bn
                            )}
                            <span className="text-muted-foreground">
                              {" · "}
                              {t(
                                `frequencies.${(i.feeHead ?? headById.get(i.feeHeadId))?.frequency ?? "monthly"}`
                              )}
                              {i.dueDay &&
                                ` · ${t("dueOn", { day: f.plain(i.dueDay) })}`}
                            </span>
                          </th>
                          <td className="py-0.5 text-right tabular-nums">
                            {f.money(i.amount)}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t font-medium">
                        <th scope="row" className="pt-1 text-left">
                          {t("totalLabel")}
                        </th>
                        <td className="pt-1 text-right tabular-nums">
                          {f.money(total)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </li>
              )
            })}
          </ul>
        </Block>
      )}
      {session && (
        <FeeStructureSheet
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          item={editing?.item ?? null}
          academicYearId={session}
          classId={classId}
          heads={heads.data ?? []}
        />
      )}
      {del.dialog(
        t("deleteStructureTitle", { name: del.target?.name ?? "" }),
        t("deleteStructureBody")
      )}
    </div>
  )
}

// --- Discounts ---------------------------------------------------------------

function DiscountsTab({ mayEdit }: { mayEdit: boolean }) {
  const t = useTranslations("fees.setup")
  const f = useSchoolFormat()
  const bn = useLocale() === "bn"
  const heads = useFeeHeadFindAll()
  const discounts = useDiscountTypeFindAll()
  const [editing, setEditing] = useState<{ item: DiscountType | null } | null>(
    null
  )
  const headById = new Map(heads.data?.map((h) => [h.id, h]))

  return (
    <>
      <Block
        id="discounts-heading"
        title={t("tabs.discounts")}
        hint={t("discountsHint")}
        addLabel={t("addDiscount")}
        onAdd={mayEdit ? () => setEditing({ item: null }) : undefined}
        query={discounts}
        empty={!discounts.data?.length}
      >
        <ul
          className="divide-y rounded-lg border"
          aria-label={t("tabs.discounts")}
        >
          {discounts.data?.map((d) => (
            <li key={d.id} className="flex items-center gap-3 p-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{d.name}</span>
                  <Badge variant="secondary">
                    {d.kind === "percent"
                      ? f.percent(d.value / 100)
                      : t("perLine", { amount: f.money(d.value) })}
                  </Badge>
                  {!d.isActive && (
                    <Badge variant="outline">{t("notInUse")}</Badge>
                  )}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t(`codes.${d.code}`)} ·{" "}
                  {d.appliesToHeadIds.length === 0
                    ? t("everyHead")
                    : d.appliesToHeadIds
                        .map((id) => headName(headById.get(id), bn))
                        .join(", ")}
                </span>
              </span>
              {mayEdit && (
                <RowMenu name={d.name} onEdit={() => setEditing({ item: d })} />
              )}
            </li>
          ))}
        </ul>
      </Block>
      <DiscountTypeSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.item ?? null}
        heads={heads.data ?? []}
      />
    </>
  )
}

// --- Late fines --------------------------------------------------------------

function FinesTab({ mayEdit }: { mayEdit: boolean }) {
  const t = useTranslations("fees.setup")
  const f = useSchoolFormat()
  const bn = useLocale() === "bn"
  const heads = useFeeHeadFindAll()
  const rules = useLateFineRuleFindAll()
  const settings = useQuery({
    ...schoolSettingsQuery(),
    enabled: allows(usePermissions(), { permission: "settings:read" }),
  })
  const [editing, setEditing] = useState<{ item: LateFineRule | null } | null>(
    null
  )
  const del = useDelete<LateFineRule>(
    lateFineRuleRemove,
    ["/api/late-fine-rules"],
    t("fineInUse")
  )
  const headById = new Map(heads.data?.map((h) => [h.id, h]))
  const schoolGrace = settings.data?.fees.graceDays

  const describe = (r: LateFineRule) => {
    const grace = r.graceDays ?? schoolGrace
    const after =
      grace === undefined
        ? t("afterSchoolGrace")
        : t("afterDays", { count: grace })
    if (r.kind === "fixed") {
      return t("fineOnce", { amount: f.money(r.amount), after })
    }
    return r.maxAmount
      ? t("finePerDayCapped", {
          amount: f.money(r.amount),
          cap: f.money(r.maxAmount),
          after,
        })
      : t("finePerDay", { amount: f.money(r.amount), after })
  }

  return (
    <>
      <Block
        id="fines-heading"
        title={t("tabs.fines")}
        hint={t("finesHint")}
        addLabel={t("addFine")}
        onAdd={mayEdit ? () => setEditing({ item: null }) : undefined}
        query={rules}
        empty={!rules.data?.length}
      >
        <ul className="divide-y rounded-lg border" aria-label={t("tabs.fines")}>
          {rules.data?.map((r) => (
            <li key={r.id} className="flex items-center gap-3 p-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{r.name}</span>
                  {!r.isActive && (
                    <Badge variant="outline">{t("notInUse")}</Badge>
                  )}
                </span>
                <span className="text-sm text-muted-foreground">
                  {describe(r)} ·{" "}
                  {r.feeHeadId
                    ? t("onHead", {
                        head: headName(
                          r.feeHead ?? headById.get(r.feeHeadId),
                          bn
                        ),
                      })
                    : t("wholeInvoice")}
                </span>
              </span>
              {mayEdit && (
                <RowMenu
                  name={r.name}
                  onEdit={() => setEditing({ item: r })}
                  onDelete={() => del.ask(r)}
                />
              )}
            </li>
          ))}
        </ul>
      </Block>
      <LateFineSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        item={editing?.item ?? null}
        heads={heads.data ?? []}
      />
      {del.dialog(
        t("deleteFineTitle", { name: del.target?.name ?? "" }),
        t("deleteFineBody")
      )}
    </>
  )
}

// --- Billing settings --------------------------------------------------------

const settingsValues = (s: FeeSettings | undefined): FeeSettingsForm => ({
  billingDay: s ? String(s.billingDay) : "",
  dueDay: s ? String(s.dueDay) : "",
  graceDays: s ? String(s.graceDays) : "",
  reminderDays: s ? s.reminderDays.join(", ") : "",
  blockResultsOnDues: s?.blockResultsOnDues ?? false,
})

function BillingTab({ mayEdit }: { mayEdit: boolean }) {
  const t = useTranslations("fees.setup")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const settings = useQuery(schoolSettingsQuery())
  const form = useMutationForm({
    schema: feeSettingsSchema,
    defaultValues: settingsValues(settings.data?.fees),
    submit: (values) =>
      updateFeeSettings({
        billingDay: Number(values.billingDay),
        dueDay: Number(values.dueDay),
        graceDays: Number(values.graceDays),
        reminderDays: reminderDays(values.reminderDays) ?? [],
        blockResultsOnDues: values.blockResultsOnDues,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all })
      toast.add({ title: t("settingsSaved"), type: "success", timeout: 4000 })
    },
  })
  const { discard } = form
  const fees = settings.data?.fees
  useEffect(() => {
    if (fees) discard(settingsValues(fees))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fees])

  if (settings.isPending) return <Skeleton className="h-64" />
  if (settings.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {ta(apiErrorMessage(settings.error))}
      </p>
    )
  }

  const field = (
    name: "billingDay" | "dueDay" | "graceDays" | "reminderDays"
  ) => ({
    ...form.form.register(name),
    ...ariaFor(`fees-${name}`, form.errorOf(name)),
    disabled: !mayEdit,
  })

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-labelledby="billing-heading"
      className="flex max-w-xl flex-col gap-4"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="billing-heading" className="font-medium">
          {t("tabs.billing")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("billingHint")}</p>
      </div>
      {form.rootError && (
        <p role="alert" className="text-sm text-destructive">
          {form.rootError}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id="fees-billingDay"
          label={t("billingDay")}
          error={form.errorOf("billingDay")}
        >
          <Input
            id="fees-billingDay"
            inputMode="numeric"
            {...field("billingDay")}
          />
        </FormField>
        <FormField
          id="fees-dueDay"
          label={t("dueDay")}
          error={form.errorOf("dueDay")}
        >
          <Input id="fees-dueDay" inputMode="numeric" {...field("dueDay")} />
        </FormField>
        <FormField
          id="fees-graceDays"
          label={t("graceDays")}
          error={form.errorOf("graceDays")}
        >
          <Input
            id="fees-graceDays"
            inputMode="numeric"
            {...field("graceDays")}
          />
        </FormField>
      </div>
      <FormField
        id="fees-reminderDays"
        label={t("reminderDays")}
        error={form.errorOf("reminderDays")}
      >
        <Input
          id="fees-reminderDays"
          inputMode="numeric"
          placeholder="3, 15"
          {...field("reminderDays")}
        />
      </FormField>
      <p className="-mt-2 text-sm text-muted-foreground">{t("reminderHint")}</p>
      <Controller
        control={form.form.control}
        name="blockResultsOnDues"
        render={({ field: f }) => (
          <label className="flex items-start justify-between gap-4 text-sm">
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("blockResults")}</span>
              <span className="text-muted-foreground">
                {t("blockResultsHint")}
              </span>
            </span>
            <Switch
              checked={f.value}
              onCheckedChange={f.onChange}
              disabled={!mayEdit}
            />
          </label>
        )}
      />
      {mayEdit && (
        <SubmitButton pending={form.pending} className="self-start">
          {t("saveSettings")}
        </SubmitButton>
      )}
    </form>
  )
}
