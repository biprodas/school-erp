"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { PaperclipIcon, PlusIcon, TagsIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { useEffect, useId, useState } from "react"

import type { ExpenseCategory, ExpenseListItemDto } from "~/api/generated/model"
import {
  expenseCreate,
  expenseCreateCategory,
  expenseUpdateCategory,
  expenseUpload,
  expenseVoid,
  useExpenseCategories,
  useExpenseFindAll,
  useExpenseFindOne,
} from "~/api/generated/tenant-fees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { parseMoney } from "~/lib/money"
import { cn } from "~/lib/utils"

import { expenseSchema, LEDGER_ACCOUNTS, type ExpenseForm } from "../schemas"

const STATUSES = ["active", "voided"] as const
/** The API takes up to ten files per voucher. */
const MAX_FILES = 10

const col = columnHelper<ExpenseListItemDto>()

const refreshExpenses = (queryClient: ReturnType<typeof useQueryClient>) =>
  invalidateApi(queryClient, "/api/expenses", "/api/ledger", "/api/fees")

/**
 * `/app/expenses` (PRD 6.10): paid expense vouchers newest first, by date
 * range, category, account and status. Recording one (`expenses:manage`)
 * takes a category, amount, cash or bank, date, note and the bills; a
 * voucher opens in a sheet (`?expense=`) with its files, and is voided
 * with a reason rather than edited. Categories are kept from here too.
 * Readers of the ledger (`ledger:read`) see the vouchers.
 */
export function Expenses() {
  const t = useTranslations("fees.expenses")
  const tTable = useTranslations("dataTable")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const mayManage = allows(permissions, { permission: "expenses:manage" })
  const mayRead = allows(permissions, {
    permission: ["expenses:manage", "ledger:read"],
  })
  const list = useListParams({
    from: parseAsString,
    to: parseAsString,
    category: parseAsString,
    account: parseAsStringLiteral(LEDGER_ACCOUNTS),
    status: parseAsStringLiteral(STATUSES),
  })
  const { from, to, category, account, status } = list.filters
  const [openId, setOpenId] = useQueryState("expense", parseAsString)
  const [recording, setRecording] = useState(false)
  const [managing, setManaging] = useState(false)
  const categories = useExpenseCategories({ query: { enabled: mayRead } })
  const query = useExpenseFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(from && { from }),
      ...(to && { to }),
      ...(category && { categoryId: category }),
      ...(account && { paidFrom: account }),
      ...(status && { status }),
    },
    { query: { placeholderData: keepPreviousData, enabled: mayRead } }
  )

  if (!mayRead) return <NoAccess />

  const columns = [
    col.accessor("voucherNo", {
      header: t("voucher"),
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          variant="link"
          className="h-auto p-0 font-medium tabular-nums"
          onClick={() => void setOpenId(row.original.id)}
        >
          {row.original.voucherNo}
        </Button>
      ),
    }),
    col.accessor("date", {
      header: t("date"),
      cell: ({ getValue }) => f.date(getValue()),
    }),
    col.accessor((row) => row.category?.name ?? "", {
      id: "category",
      header: t("category"),
      cell: ({ row }) => (
        <span className="flex flex-col">
          <span>{row.original.category?.name ?? "–"}</span>
          {row.original.note && (
            <span className="line-clamp-1 max-w-xs text-sm text-muted-foreground">
              {row.original.note}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("paidFrom", {
      header: t("paidFrom"),
      cell: ({ getValue }) => t(`accounts.${getValue()}`),
    }),
    col.accessor("amount", {
      header: t("amount"),
      cell: ({ row }) => (
        <span
          className={cn(
            "block text-right tabular-nums",
            row.original.voidedAt && "text-muted-foreground line-through"
          )}
        >
          {f.money(row.original.amount)}
        </span>
      ),
    }),
    col.display({
      id: "status",
      header: t("status"),
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          {row.original.voidedAt ? (
            <Badge variant="outline">{t("statuses.voided")}</Badge>
          ) : (
            <Badge variant="secondary">{t("statuses.active")}</Badge>
          )}
          {row.original.attachmentFileIds.length > 0 && (
            <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
              <PaperclipIcon aria-hidden className="size-3.5" />
              <span className="sr-only">{t("attachmentCount")}</span>
              {row.original.attachmentFileIds.length}
            </span>
          )}
        </span>
      ),
    }),
  ]

  const record = mayManage ? (
    <Button onClick={() => setRecording(true)}>
      <PlusIcon data-icon="inline-start" />
      {t("record")}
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
          action: record,
        }}
        toolbar={
          <>
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label htmlFor="expenses-from">{t("from")}</Label>
              <Input
                id="expenses-from"
                type="date"
                value={from ?? ""}
                max={to ?? undefined}
                onChange={(event) =>
                  list.setFilter("from", event.target.value || null)
                }
              />
            </div>
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label htmlFor="expenses-to">{t("to")}</Label>
              <Input
                id="expenses-to"
                type="date"
                value={to ?? ""}
                min={from ?? undefined}
                onChange={(event) =>
                  list.setFilter("to", event.target.value || null)
                }
              />
            </div>
            <SelectFilter
              label={t("category")}
              allLabel={tTable("all")}
              value={category}
              onChange={(value) => list.setFilter("category", value)}
              options={(categories.data ?? []).map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />
            <SelectFilter
              label={t("paidFrom")}
              allLabel={tTable("all")}
              value={account}
              onChange={(value) => list.setFilter("account", value)}
              options={LEDGER_ACCOUNTS.map((value) => ({
                value,
                label: t(`accounts.${value}`),
              }))}
            />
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
            {mayManage && (
              <div className="flex gap-2 sm:ml-auto">
                <Button variant="outline" onClick={() => setManaging(true)}>
                  <TagsIcon data-icon="inline-start" />
                  {t("categories")}
                </Button>
                {record}
              </div>
            )}
          </>
        }
      />
      <ExpenseSheet
        expenseId={openId}
        onClose={() => void setOpenId(null)}
        mayVoid={mayManage}
      />
      {mayManage && (
        <>
          <RecordExpenseSheet
            open={recording}
            onOpenChange={setRecording}
            categories={categories.data ?? []}
            onAddCategories={() => {
              setRecording(false)
              setManaging(true)
            }}
          />
          <CategoriesSheet
            open={managing}
            onOpenChange={setManaging}
            categories={categories.data ?? []}
          />
        </>
      )}
    </>
  )
}

/**
 * Records a paid voucher: the files are uploaded first, then the voucher
 * takes their ids. Its number comes from the school's numbering settings.
 */
function RecordExpenseSheet({
  open,
  onOpenChange,
  categories,
  onAddCategories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: ExpenseCategory[]
  onAddCategories: () => void
}) {
  const t = useTranslations("fees.expenses")
  const queryClient = useQueryClient()
  const today = useSchoolToday()
  const filesId = useId()
  const [files, setFiles] = useState<File[]>([])
  const active = categories.filter((c) => c.isActive)
  const values = (): ExpenseForm => ({
    categoryId: active[0]?.id ?? "",
    amount: "",
    paidFrom: "cash",
    date: today,
    note: "",
  })
  const sheet = useMutationForm({
    schema: expenseSchema,
    defaultValues: values(),
    submit: async (form) => {
      const attachmentFileIds: string[] = []
      for (const file of files) {
        attachmentFileIds.push((await expenseUpload({ file })).fileId)
      }
      return expenseCreate({
        categoryId: form.categoryId,
        amount: parseMoney(form.amount)!,
        paidFrom: form.paidFrom,
        date: form.date,
        ...(form.note && { note: form.note }),
        ...(attachmentFileIds.length && { attachmentFileIds }),
      })
    },
    messages: {
      EXPENSE_CATEGORY_INACTIVE: t("categoryInactive"),
      FILE_TYPE_NOT_ALLOWED: t("fileType"),
      FILE_TOO_LARGE: t("fileTooLarge"),
    },
    onSuccess: async (expense) => {
      await refreshExpenses(queryClient)
      toast.add({
        title: t("recorded", { voucher: expense.voucherNo }),
        type: "success",
        timeout: 5000,
      })
      close(false)
    },
  })
  const { discard } = sheet
  const firstActive = active[0]?.id
  useEffect(() => {
    if (open) discard(values())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, firstActive])
  const { register } = sheet.form
  /** Closing forgets the chosen files. */
  const close = (next: boolean) => {
    if (!next) setFiles([])
    onOpenChange(next)
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={close}
      title={t("record")}
      description={t("recordDescription")}
      form={sheet}
      submitLabel={t("recordSubmit")}
    >
      {active.length === 0 ? (
        <div className="flex flex-col items-start gap-2 text-sm">
          <p className="text-muted-foreground">{t("noCategories")}</p>
          <Button type="button" variant="outline" onClick={onAddCategories}>
            {t("addCategories")}
          </Button>
        </div>
      ) : (
        <FormField
          id="expense-category"
          label={t("category")}
          error={sheet.errorOf("categoryId")}
        >
          <NativeSelect id="expense-category" {...register("categoryId")}>
            {active.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>
                {c.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="expense-amount"
          label={t("amountTaka")}
          error={sheet.errorOf("amount")}
        >
          <Input
            id="expense-amount"
            inputMode="decimal"
            autoComplete="off"
            {...register("amount")}
            {...ariaFor("expense-amount", sheet.errorOf("amount"))}
          />
        </FormField>
        <FormField id="expense-account" label={t("paidFrom")}>
          <NativeSelect id="expense-account" {...register("paidFrom")}>
            {LEDGER_ACCOUNTS.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {t(`accounts.${value}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <FormField
        id="expense-date"
        label={t("date")}
        error={sheet.errorOf("date")}
      >
        <Input
          id="expense-date"
          type="date"
          max={today}
          {...register("date")}
          {...ariaFor("expense-date", sheet.errorOf("date"))}
        />
      </FormField>
      <FormField
        id="expense-note"
        label={t("noteOptional")}
        error={sheet.errorOf("note")}
      >
        <Textarea
          id="expense-note"
          rows={3}
          maxLength={1000}
          {...register("note")}
          {...ariaFor("expense-note", sheet.errorOf("note"))}
        />
      </FormField>
      <FormField id={filesId} label={t("bills")}>
        <Input
          id={filesId}
          type="file"
          multiple
          accept="image/*,application/pdf"
          aria-describedby={`${filesId}-hint`}
          onChange={(event) =>
            setFiles(Array.from(event.target.files ?? []).slice(0, MAX_FILES))
          }
        />
      </FormField>
      <p id={`${filesId}-hint`} className="-mt-2 text-sm text-muted-foreground">
        {files.length
          ? t("filesChosen", { count: files.length })
          : t("billsHint", { max: MAX_FILES })}
      </p>
    </FormSheet>
  )
}

/** One voucher: what was paid, from where, by whom, its bills, voiding. */
function ExpenseSheet({
  expenseId,
  onClose,
  mayVoid,
}: {
  expenseId: string | null
  onClose: () => void
  mayVoid: boolean
}) {
  const t = useTranslations("fees.expenses")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const query = useExpenseFindOne(expenseId ?? "", {
    query: { enabled: !!expenseId },
  })
  const expense = query.data
  const [voiding, setVoiding] = useState(false)
  const voidIt = useMutation({
    mutationFn: (reason: string) => expenseVoid(expenseId!, { reason }),
    onSuccess: async () => {
      await refreshExpenses(queryClient)
      setVoiding(false)
      toast.add({ title: t("voided"), type: "success", timeout: 4000 })
    },
  })
  const voidError = !voidIt.error
    ? null
    : isApiError(voidIt.error) && voidIt.error.code === "EXPENSE_VOID"
      ? t("alreadyVoid")
      : ta(apiErrorMessage(voidIt.error))
  const canVoid = mayVoid && !!expense && !expense.voidedAt

  return (
    <Sheet
      open={expenseId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {expense
              ? t("voucherTitle", { voucher: expense.voucherNo })
              : t("voucher")}
          </SheetTitle>
          <SheetDescription>
            {expense ? (expense.category?.name ?? "–") : t("loading")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4">
          {query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(query.error))}
            </p>
          ) : !expense ? (
            <Skeleton className="h-48" />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <dt className="text-muted-foreground">{t("amount")}</dt>
                  <dd
                    className={cn(
                      "font-medium tabular-nums",
                      expense.voidedAt && "text-muted-foreground line-through"
                    )}
                  >
                    {f.money(expense.amount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("paidFrom")}</dt>
                  <dd>{t(`accounts.${expense.paidFrom}`)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("date")}</dt>
                  <dd>{f.date(expense.date)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("recordedBy")}</dt>
                  <dd>
                    {expense.createdByName ?? "–"}
                    <span className="block text-muted-foreground">
                      {f.dateTime(expense.createdAt)}
                    </span>
                  </dd>
                </div>
                {expense.note && (
                  <div className="col-span-2">
                    <dt className="text-muted-foreground">{t("note")}</dt>
                    <dd className="whitespace-pre-line">{expense.note}</dd>
                  </div>
                )}
              </dl>

              {expense.voidedAt && (
                <p className="rounded-lg border border-dashed p-3 text-sm">
                  {t("voidedOn", {
                    date: f.dateTime(expense.voidedAt),
                    name: expense.voidedByName ?? "–",
                    reason: expense.voidReason ?? "–",
                  })}
                </p>
              )}

              <section
                aria-labelledby="expense-bills"
                className="flex flex-col gap-2"
              >
                <h3 id="expense-bills" className="text-sm font-medium">
                  {t("bills")}
                </h3>
                {expense.attachments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("noBills")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {expense.attachments.map((file) => (
                      <li key={file.fileId}>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                        >
                          <PaperclipIcon aria-hidden className="size-4" />
                          {file.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
        {canVoid && (
          <SheetFooter>
            <Button
              variant="outline"
              onClick={() => {
                voidIt.reset()
                setVoiding(true)
              }}
            >
              {t("void")}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
      <ConfirmDialog
        open={voiding}
        onOpenChange={setVoiding}
        title={t("voidTitle", { voucher: expense?.voucherNo ?? "" })}
        description={t("voidDescription", {
          amount: expense ? f.money(expense.amount) : "",
          account: expense ? t(`accounts.${expense.paidFrom}`) : "",
        })}
        confirmLabel={t("void")}
        destructive
        reason={{ label: t("voidReason") }}
        pending={voidIt.isPending}
        error={voidError}
        onConfirm={(reason) => voidIt.mutate(reason)}
      />
    </Sheet>
  )
}

/**
 * The school's expense categories: add one, rename one, or take one out
 * of use (it stays on its vouchers).
 */
function CategoriesSheet({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: ExpenseCategory[]
}) {
  const t = useTranslations("fees.expenses")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null
  )
  const errorText = (error: unknown) =>
    isApiError(error) && error.code === "EXPENSE_CATEGORY_EXISTS"
      ? t("categoryExists")
      : ta(apiErrorMessage(error))
  const refresh = () => invalidateApi(queryClient, "/api/expenses/categories")
  const add = useMutation({
    mutationFn: (value: string) => expenseCreateCategory({ name: value }),
    onSuccess: async () => {
      await refresh()
      setName("")
    },
  })
  const update = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string
      name?: string
      isActive?: boolean
    }) => expenseUpdateCategory(id, body),
    onSuccess: async () => {
      await refresh()
      setEditing(null)
    },
  })
  const failure = add.error ?? update.error

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setEditing(null)
          add.reset()
          update.reset()
        }
        onOpenChange(next)
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("categories")}</SheetTitle>
          <SheetDescription>{t("categoriesDescription")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (name.trim()) add.mutate(name.trim())
            }}
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="category-new">{t("newCategory")}</Label>
              <Input
                id="category-new"
                value={name}
                maxLength={80}
                autoComplete="off"
                placeholder={t("categoryPlaceholder")}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={add.isPending || !name.trim()}>
              {t("addCategory")}
            </Button>
          </form>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {errorText(failure)}
            </p>
          )}
          {categories.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noCategories")}</p>
          ) : (
            <ul className="flex flex-col divide-y rounded-lg border">
              {categories.map((c) => (
                <li key={c.id} className="flex items-center gap-3 p-3">
                  {editing?.id === c.id ? (
                    <form
                      className="flex flex-1 items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const next = editing.name.trim()
                        if (next && next !== c.name) {
                          update.mutate({ id: c.id, name: next })
                        } else setEditing(null)
                      }}
                    >
                      <Input
                        aria-label={t("renameOf", { name: c.name })}
                        value={editing.name}
                        maxLength={80}
                        autoFocus
                        onChange={(event) =>
                          setEditing({ id: c.id, name: event.target.value })
                        }
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={update.isPending}
                      >
                        {t("save")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(null)}
                      >
                        {t("cancel")}
                      </Button>
                    </form>
                  ) : (
                    <>
                      <span
                        className={cn(
                          "flex-1",
                          !c.isActive && "text-muted-foreground"
                        )}
                      >
                        {c.name}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("renameOf", { name: c.name })}
                        onClick={() => {
                          update.reset()
                          setEditing({ id: c.id, name: c.name })
                        }}
                      >
                        {t("rename")}
                      </Button>
                      <Switch
                        aria-label={t("inUseOf", { name: c.name })}
                        checked={c.isActive}
                        disabled={update.isPending}
                        onCheckedChange={(checked) =>
                          update.mutate({ id: c.id, isActive: checked })
                        }
                      />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
