"use client"

import { keepPreviousData } from "@tanstack/react-query"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"

import type { LedgerBookEntryDto } from "~/api/generated/model"
import { useLedgerBook } from "~/api/generated/tenant-fees"
import { NoAccess } from "~/components/no-access"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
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
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { LEDGER_ACCOUNTS } from "../schemas"

/**
 * Where an entry came from, as a link: payments and cancelled receipts
 * open the payment, expenses and voided vouchers the voucher. Refunds
 * have no page of their own.
 */
export function sourceHref(
  entry: Pick<LedgerBookEntryDto, "sourceType" | "sourceId">,
  may: { payments: boolean; expenses: boolean }
): string | null {
  switch (entry.sourceType) {
    case "payment":
    case "payment_reversal":
      return may.payments
        ? `/app/fees/payments?payment=${entry.sourceId}`
        : null
    case "expense":
    case "expense_void":
      return may.expenses ? `/app/expenses?expense=${entry.sourceId}` : null
    default:
      return null
  }
}

/**
 * `/app/ledger` (PRD 6.10, `ledger:read`): the cash book and the bank
 * book over a date range (this month so far by default), with the opening
 * balance, every payment, cancelled receipt, refund, expense and voided
 * voucher with the running balance, and the closing balance.
 */
export function LedgerBook() {
  const t = useTranslations("fees.ledger")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const mayRead = allows(permissions, { permission: "ledger:read" })
  const may = {
    payments: allows(permissions, {
      permission: ["fees:collect", "ledger:read"],
    }),
    expenses: allows(permissions, {
      permission: ["expenses:manage", "ledger:read"],
    }),
  }
  const today = useSchoolToday()
  const [params, setParams] = useQueryStates(
    {
      account: parseAsStringLiteral(LEDGER_ACCOUNTS).withDefault("cash"),
      from: parseAsString,
      to: parseAsString,
    },
    { history: "push", scroll: false }
  )
  const account = params.account
  const from = params.from ?? `${today.slice(0, 8)}01`
  const to = params.to ?? today
  const backwards = to < from
  const query = useLedgerBook(
    { account, from, to },
    {
      query: {
        enabled: mayRead && !backwards,
        placeholderData: keepPreviousData,
      },
    }
  )
  const book = query.data

  if (!mayRead) return <NoAccess />

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <Tabs
          value={account}
          onValueChange={(value) =>
            void setParams({
              account: value as (typeof LEDGER_ACCOUNTS)[number],
            })
          }
        >
          <TabsList aria-label={t("account")}>
            {LEDGER_ACCOUNTS.map((value) => (
              <TabsTrigger key={value} value={value}>
                {t(`books.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex w-full flex-col gap-1.5 sm:w-40">
          <Label htmlFor="ledger-from">{t("from")}</Label>
          <Input
            id="ledger-from"
            type="date"
            value={from}
            max={to}
            onChange={(event) =>
              void setParams({ from: event.target.value || null })
            }
          />
        </div>
        <div className="flex w-full flex-col gap-1.5 sm:w-40">
          <Label htmlFor="ledger-to">{t("to")}</Label>
          <Input
            id="ledger-to"
            type="date"
            value={to}
            min={from}
            onChange={(event) =>
              void setParams({ to: event.target.value || null })
            }
          />
        </div>
      </div>

      {backwards ? (
        <p role="alert" className="text-sm text-destructive">
          {t("backwards")}
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : !book ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <section aria-labelledby="ledger-summary">
            <h2 id="ledger-summary" className="sr-only">
              {t("summary")}
            </h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ["opening", book.opening],
                  ["income", book.income],
                  ["expense", book.expense],
                  ["closing", book.closing],
                ] as const
              ).map(([key, amount]) => (
                <div key={key} className="rounded-lg border p-3">
                  <dt className="text-sm text-muted-foreground">
                    {t(`totals.${key}`)}
                  </dt>
                  <dd className="text-lg font-medium tabular-nums">
                    {f.money(amount)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div
            className={cn(
              "overflow-x-auto",
              query.isPlaceholderData && "opacity-60"
            )}
          >
            <Table>
              <caption className="sr-only">
                {t("caption", {
                  book: t(`books.${account}`),
                  from: f.date(from),
                  to: f.date(to),
                })}
              </caption>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("description")}</TableHead>
                  <TableHead className="text-right">{t("in")}</TableHead>
                  <TableHead className="text-right">{t("out")}</TableHead>
                  <TableHead className="text-right">{t("balance")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>{f.date(from)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {t("openingRow")}
                  </TableCell>
                  <TableCell />
                  <TableCell />
                  <TableCell className="text-right tabular-nums">
                    {f.money(book.opening)}
                  </TableCell>
                </TableRow>
                {book.entries.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-6 text-center text-muted-foreground"
                    >
                      {t("empty")}
                    </TableCell>
                  </TableRow>
                ) : (
                  book.entries.map((entry) => {
                    const href = sourceHref(entry, may)
                    return (
                      <TableRow key={entry.id}>
                        <TableCell>{f.date(entry.date)}</TableCell>
                        <TableCell>
                          <span className="flex flex-col">
                            {href ? (
                              <Link href={href} className="hover:underline">
                                {entry.description}
                              </Link>
                            ) : (
                              <span>{entry.description}</span>
                            )}
                            <span className="text-sm text-muted-foreground">
                              {t(`sources.${source(entry.sourceType)}`)}
                            </span>
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {entry.income ? f.money(entry.income) : ""}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {entry.expense ? f.money(entry.expense) : ""}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {f.money(entry.balance)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={2}>{t("closingRow")}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(book.income)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(book.expense)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {f.money(book.closing)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </>
      )}
    </div>
  )
}

const SOURCES = [
  "payment",
  "payment_reversal",
  "refund",
  "expense",
  "expense_void",
] as const

/** A known source type, or "other" for one this screen doesn't know yet. */
const source = (type: string) =>
  (SOURCES as readonly string[]).includes(type)
    ? (type as (typeof SOURCES)[number])
    : "other"
