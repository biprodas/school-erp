import { fireEvent, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { LedgerBook, sourceHref } from "./ledger-book"

afterEach(() => vi.unstubAllGlobals())

const BOOK = {
  account: "bank",
  from: "2026-12-01",
  to: "2026-12-31",
  opening: 100_000,
  income: 50_000,
  expense: 20_000,
  closing: 130_000,
  entries: [
    {
      id: "e1",
      date: "2026-12-05",
      description: "Receipt RCT-0001",
      sourceType: "payment",
      sourceId: "p1",
      income: 50_000,
      expense: 0,
      balance: 150_000,
    },
    {
      id: "e2",
      date: "2026-12-06",
      description: "EXP-2026-00001: Stationery",
      sourceType: "expense",
      sourceId: "x1",
      income: 0,
      expense: 20_000,
      balance: 130_000,
    },
  ],
}

describe("sourceHref", () => {
  const all = { payments: true, expenses: true }
  it("opens the payment or the voucher behind an entry", () => {
    expect(
      sourceHref({ sourceType: "payment_reversal", sourceId: "p1" }, all)
    ).toBe("/app/fees/payments?payment=p1")
    expect(
      sourceHref({ sourceType: "expense_void", sourceId: "x1" }, all)
    ).toBe("/app/expenses?expense=x1")
    expect(sourceHref({ sourceType: "refund", sourceId: "a1" }, all)).toBeNull()
    expect(
      sourceHref(
        { sourceType: "payment", sourceId: "p1" },
        { payments: false, expenses: true }
      )
    ).toBeNull()
  })
})

describe("LedgerBook", () => {
  it("shows a book's balances and entries, and refuses a backwards range", async () => {
    const api = mockApi(({ path }) =>
      path === "/api/ledger/book" ? ok(BOOK) : undefined
    )
    renderApp(<LedgerBook />, "?account=bank&from=2026-12-01&to=2026-12-31")

    const summary = await screen.findByRole("region", { name: "Balances" })
    expect(summary.textContent).toContain("Opening balance৳1,000.00")
    expect(summary.textContent).toContain("Closing balance৳1,300.00")
    const table = screen.getByRole("table", {
      name: "Bank book, 1 Dec 2026 to 31 Dec 2026",
    })
    const rows = within(table).getAllByRole("row")
    expect(rows[1].textContent).toContain("Opening balance")
    expect(rows[2].textContent).toContain("Fee payment")
    expect(rows[2].textContent).toContain("৳1,500.00")
    expect(
      within(rows[3]).getByRole("link", { name: "EXP-2026-00001: Stationery" })
    ).toHaveProperty(
      "href",
      expect.stringContaining("/app/expenses?expense=x1")
    )
    const call = api.calls.find((c) => c.path === "/api/ledger/book")!
    expect(Object.fromEntries(call.query)).toEqual({
      account: "bank",
      from: "2026-12-01",
      to: "2026-12-31",
    })

    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-11-01" },
    })
    expect(
      await screen.findByText("The end date is before the start date.")
    ).toBeTruthy()
  })
})
