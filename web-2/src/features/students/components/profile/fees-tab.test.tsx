import { screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { FeesTab } from "./fees-tab"

afterEach(() => vi.unstubAllGlobals())

const invoice = (
  id: string,
  period: string,
  status: string,
  netTotal: number,
  outstanding: number
) => ({
  id,
  number: `INV-${period}`,
  period,
  dueDate: `${period}-10`,
  status,
  netTotal,
  outstanding,
  lines: [],
})

const STATEMENT = {
  studentId: "st1",
  billed: 450000,
  discounts: 30000,
  adjusted: 0,
  collected: 250000,
  outstanding: 170000,
  invoices: [
    invoice("i10", "2026-10", "paid", 140000, 0),
    invoice("i11", "2026-11", "partially_paid", 140000, 30000),
    invoice("i12", "2026-12", "open", 140000, 140000),
  ],
  payments: [
    {
      id: "p2",
      amount: 300000,
      applied: 150000,
      channel: "cash",
      status: "completed",
      receivedAt: "2026-12-05T04:00:00.000Z",
      receiptId: "r2",
      receiptNumber: "RCT-0002",
      receiptStatus: "valid",
    },
    {
      id: "p1",
      amount: 100000,
      applied: 100000,
      channel: "card",
      status: "reversed",
      receivedAt: "2026-11-05T04:00:00.000Z",
      receiptId: "r1",
      receiptNumber: "RCT-0001",
      receiptStatus: "cancelled",
    },
  ],
}

describe("FeesTab", () => {
  it("shows the balance, invoices newest first and each payment's part", async () => {
    mockApi(({ path }) =>
      path === "/api/invoices/statement/st1" ? ok(STATEMENT) : undefined
    )
    renderApp(<FeesTab studentId="st1" />)

    const invoices = await screen.findByRole("table", { name: "Invoices" })
    const rows = within(invoices).getAllByRole("row")
    expect(rows[1].textContent).toContain("INV-2026-12")
    expect(rows[1].textContent).toContain("Unpaid")
    expect(rows[3].textContent).toContain("Paid")

    expect(
      screen.getByText("Discounts", { selector: "dt" }).nextSibling?.textContent
    ).toBe("-৳300.00")
    expect(
      screen.getByText("Owed", { selector: "dt" }).nextSibling?.textContent
    ).toBe("৳1,700.00")
    expect(screen.queryByText("Waivers and corrections")).toBeNull()

    const payments = screen.getByRole("table", { name: "Payments" })
    const [, guardian, cancelled] = within(payments).getAllByRole("row")
    // A guardian's payment for two children: this child's part of it.
    expect(guardian.textContent).toContain("৳1,500.00of ৳3,000.00")
    expect(
      within(guardian).getByRole("link", { name: "RCT-0002" })
    ).toHaveProperty(
      "href",
      expect.stringContaining("/app/fees/payments?payment=p2")
    )
    expect(cancelled.textContent).toContain("Cancelled")

    expect(
      screen.getByRole("link", { name: "Collect fees" }).getAttribute("href")
    ).toBe("/app/fees/collect?student=st1")
  })
})
