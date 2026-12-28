import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, page, renderApp } from "~/test/api"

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
    renderApp(<FeesTab studentId="st1" studentName="Rina Akter" />)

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

  it("lists the student's discounts and asks for one", async () => {
    const api = mockApi(({ method, path, query }) => {
      if (path === "/api/invoices/statement/st1") return ok(STATEMENT)
      if (method === "GET" && path === "/api/student-discounts") {
        expect(query.get("studentId")).toBe("st1")
        return page([
          {
            id: "d1",
            discountType: {
              id: "t1",
              name: "Sibling",
              kind: "percent",
              value: 2500,
            },
            valueOverride: null,
            fromPeriod: "2026-01",
            toPeriod: "2026-06",
            status: "approved",
            decisionNote: null,
          },
        ])
      }
      if (path === "/api/discount-types") {
        return ok([
          {
            id: "t1",
            name: "Sibling",
            kind: "percent",
            value: 2500,
            isActive: true,
          },
          {
            id: "t2",
            name: "Staff child",
            kind: "fixed",
            value: 50000,
            isActive: true,
          },
          { id: "t3", name: "Old", kind: "fixed", value: 100, isActive: false },
        ])
      }
      if (method === "POST" && path === "/api/student-discounts") {
        return ok({ id: "d2", status: "pending" }, undefined, 201)
      }
      return undefined
    })
    renderApp(<FeesTab studentId="st1" studentName="Rina Akter" />)

    const discounts = await screen.findByRole("region", {
      name: "Discounts given",
    })
    expect(discounts.textContent).toContain("Sibling · 25%")
    expect(discounts.textContent).toContain("January 2026 to June 2026")
    expect(discounts.textContent).toContain("Approved")

    await userEvent.click(
      screen.getByRole("button", { name: "Request discount" })
    )
    const form = await screen.findByRole("dialog", {
      name: "Discount for Rina Akter",
    })
    const type = within(form).getByLabelText("Discount")
    await waitFor(() =>
      expect(within(type).getAllByRole("option")).toHaveLength(2)
    )
    await userEvent.selectOptions(type, "t2")
    await userEvent.type(
      within(form).getByLabelText("This student's amount in ৳ (optional)"),
      "250"
    )
    await userEvent.click(
      within(form).getByRole("button", { name: "Send for approval" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      studentId: "st1",
      discountTypeId: "t2",
      valueOverride: 25000,
      fromPeriod: expect.stringMatching(/^\d{4}-\d{2}$/),
    })
  })
})
