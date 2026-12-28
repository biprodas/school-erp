import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { Payments } from "./payments"

afterEach(() => vi.unstubAllGlobals())

const PAYMENT = {
  id: "p1",
  studentId: "st1",
  student: { id: "st1", fullName: "Nusrat Jahan" },
  payerGuardianId: null,
  payerGuardian: null,
  channel: "cheque",
  reference: "CHQ-77",
  amount: 200000,
  receivedAt: "2026-12-28T04:00:00.000Z",
  receivedOn: "2026-12-28",
  receivedBy: "u1",
  receivedByName: "Front Desk",
  status: "completed",
  receiptId: "r1",
  receiptNumber: "RCT-0001",
  receiptStatus: "valid",
}

const allocation = (id: string, period: string, amount: number) => ({
  id,
  amount,
  reversedAt: null as string | null,
  invoiceId: `inv-${period}`,
  invoiceNumber: `INV-${period}`,
  studentId: "st1",
  studentName: "Nusrat Jahan",
  admissionNumber: "S-1",
  invoiceLineId: `l-${id}`,
  description: "Tuition",
  period,
})

const RECEIPT = {
  id: "r1",
  number: "RCT-0001",
  paymentId: "p1",
  payment: PAYMENT,
  issuedAt: PAYMENT.receivedAt,
  issuedBy: "u1",
  issuedByName: "Front Desk",
  status: "valid",
  cancelReason: null,
  cancelledBy: null,
  cancelledByName: null,
  cancelledAt: null,
  allocations: [
    allocation("a1", "2026-11", 150000),
    allocation("a2", "2026-12", 50000),
  ],
}

const META = { page: 1, limit: 20, total: 1, totalPages: 1 }

describe("Payments", () => {
  it("lists payments by date with their receipt and who took them", async () => {
    const api = mockApi(({ path }) =>
      path === "/api/payments" ? ok([PAYMENT], META) : undefined
    )
    renderApp(<Payments />, "?from=2026-12-01&to=2026-12-31&status=completed")

    const table = await screen.findByRole("table", { name: "Payments" })
    const row = within(table).getAllByRole("row")[1]
    expect(row.textContent).toContain("RCT-0001")
    expect(row.textContent).toContain("Nusrat Jahan")
    expect(row.textContent).toContain("৳2,000.00")
    expect(row.textContent).toContain("ChequeCHQ-77")
    expect(row.textContent).toContain("by Front Desk")
    const query = api.calls.find((c) => c.path === "/api/payments")!.query
    expect(Object.fromEntries(query)).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      status: "completed",
    })
  })

  it("shows what a payment settled and cancels its receipt with a reason", async () => {
    let cancelled = false
    const api = mockApi(({ method, path }) => {
      if (path === "/api/payments") return ok([PAYMENT], META)
      if (path === "/api/payments/p1/receipt") {
        return ok(
          cancelled
            ? {
                ...RECEIPT,
                status: "cancelled",
                payment: { ...PAYMENT, status: "reversed" },
                cancelReason: "Bounced cheque",
                cancelledByName: "Head Clerk",
                cancelledAt: "2026-12-28T06:00:00.000Z",
                allocations: RECEIPT.allocations.map((a) => ({
                  ...a,
                  reversedAt: "2026-12-28T06:00:00.000Z",
                })),
              }
            : RECEIPT
        )
      }
      if (method === "POST" && path === "/api/receipts/r1/cancel") {
        cancelled = true
        return ok({ ...RECEIPT, status: "cancelled" })
      }
      return undefined
    })
    renderApp(<Payments />, "?payment=p1")

    const sheet = await screen.findByRole("dialog", {
      name: "Receipt RCT-0001",
    })
    const settled = await within(sheet).findByRole("table", {
      name: "What this payment settled",
    })
    const rows = within(settled).getAllByRole("row")
    expect(rows[1].textContent).toContain("November 2026")
    expect(rows[1].textContent).toContain("INV-2026-11")
    expect(rows[1].textContent).toContain("৳1,500.00")
    expect(within(sheet).getByText("by Front Desk")).toBeTruthy()

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Cancel receipt" })
    )
    const confirm = await screen.findByRole("alertdialog")
    expect(confirm.textContent).toContain(
      "The payment of ৳2,000.00 is reversed"
    )
    await userEvent.type(
      within(confirm).getByLabelText("Reason"),
      "Bounced cheque"
    )
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Cancel receipt" })
    )

    await waitFor(() =>
      expect(api.writes()[0]).toMatchObject({
        path: "/api/receipts/r1/cancel",
        body: { reason: "Bounced cheque" },
      })
    )
    expect(
      await within(sheet).findByText(/by Head Clerk: Bounced cheque/)
    ).toBeTruthy()
    expect(
      within(sheet).queryByRole("button", { name: "Cancel receipt" })
    ).toBeNull()
  })

  it("explains why a refunded payment's receipt can't be cancelled", async () => {
    mockApi(({ method, path }) => {
      if (path === "/api/payments") return ok([PAYMENT], META)
      if (path === "/api/payments/p1/receipt") return ok(RECEIPT)
      if (method === "POST") return fail(409, "PAYMENT_REFUNDED")
      return undefined
    })
    renderApp(<Payments />, "?payment=p1")

    const sheet = await screen.findByRole("dialog", {
      name: "Receipt RCT-0001",
    })
    await userEvent.click(
      await within(sheet).findByRole("button", { name: "Cancel receipt" })
    )
    const confirm = await screen.findByRole("alertdialog")
    await userEvent.type(within(confirm).getByLabelText("Reason"), "Mistake")
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Cancel receipt" })
    )
    expect(
      await within(confirm).findByText(/was refunded, so its receipt/)
    ).toBeTruthy()
  })
})
