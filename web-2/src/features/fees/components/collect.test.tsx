import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp, type ApiCall } from "~/test/api"

import { Collect } from "./collect"

afterEach(() => vi.unstubAllGlobals())

const line = (
  id: string,
  name: string,
  period: string,
  outstanding: number
) => ({
  id,
  kind: "fee",
  period,
  description: name,
  feeHead: { id: `h-${name}`, name },
  cancelled: false,
  amount: outstanding,
  discount: 0,
  net: outstanding,
  outstanding,
})

const STATEMENT = {
  studentId: "st1",
  billed: 450000,
  discounts: 0,
  adjusted: 0,
  collected: 0,
  outstanding: 300000,
  invoices: [
    {
      id: "dec",
      number: "INV-2",
      status: "open",
      dueDate: "2026-12-10",
      lines: [line("l-dec", "Tuition", "2026-12", 150000)],
    },
    {
      id: "nov",
      number: "INV-1",
      status: "open",
      dueDate: "2026-11-10",
      lines: [line("l-nov", "Tuition", "2026-11", 150000)],
    },
  ],
}

const RECEIPT = {
  id: "r1",
  number: "RCT-0001",
  paymentId: "p1",
  payment: { id: "p1", amount: 200000, channel: "cash" },
  issuedAt: "2026-12-28T04:00:00.000Z",
  status: "valid",
  allocations: [
    { id: "a1", amount: 150000, description: "Tuition", period: "2026-11" },
    { id: "a2", amount: 50000, description: "Tuition", period: "2026-12" },
  ],
}

/** The student, their enrollment and statement; `extra` answers the rest. */
const counter = (extra: (call: ApiCall) => Response | undefined) =>
  mockApi((call) => {
    const { path } = call
    if (path === "/api/students/st1") {
      return ok({ id: "st1", fullName: "Nusrat Jahan", admissionNumber: "S-1" })
    }
    if (path === "/api/enrollments") {
      return ok(
        [
          {
            id: "e1",
            section: { name: "A", schoolClass: { name: "Class 6" } },
          },
        ],
        { page: 1, limit: 1, total: 1, totalPages: 1 }
      )
    }
    if (path === "/api/invoices/statement/st1") return ok(STATEMENT)
    return extra(call)
  })

describe("Collect", () => {
  it("shows which lines a payment settles, collects it and prints", async () => {
    const api = counter(({ method, path }) => {
      if (method === "POST" && path === "/api/payments") return ok(RECEIPT)
      if (path === "/api/receipts/r1/pdf") {
        return ok({ id: "job1", status: "queued" }, undefined, 202)
      }
      if (path === "/api/jobs/job1") {
        return ok({ id: "job1", status: "running", progress: 40 })
      }
      return undefined
    })
    renderApp(<Collect />, "?student=st1")

    const dues = await screen.findByRole("table", {
      name: "What Nusrat Jahan owes",
    })
    // November is older, so it is settled first.
    await userEvent.type(screen.getByLabelText("Amount received (৳)"), "2,000")
    const rows = within(dues).getAllByRole("row")
    expect(rows[1].textContent).toContain("November 2026")
    expect(rows[1].textContent).toContain("৳1,500.00৳1,500.00")
    expect(rows[2].textContent).toContain("৳1,500.00৳500.00")
    expect(
      screen.getByText(
        "Settles 2 lines, oldest first. ৳1,000.00 still owed after this."
      )
    ).toBeTruthy()

    await userEvent.click(
      screen.getByRole("button", { name: "Collect ৳2,000.00" })
    )
    expect(
      await screen.findByRole("heading", { name: "Receipt RCT-0001 saved" })
    ).toBeTruthy()
    const post = api.writes()[0]
    expect(post.body).toEqual({
      studentId: "st1",
      channel: "cash",
      amount: 200000,
      allocations: [
        { invoiceLineId: "l-nov", amount: 150000 },
        { invoiceLineId: "l-dec", amount: 50000 },
      ],
    })
    expect(post.headers.get("Idempotency-Key")).toBeTruthy()

    await userEvent.click(screen.getByRole("button", { name: "Print receipt" }))
    await waitFor(() => expect(api.writes()).toHaveLength(2))
    expect(api.writes()[1]).toMatchObject({
      path: "/api/receipts/r1/pdf",
      body: { paper: "80mm" },
    })
  })

  it("refuses more than is owed without sending anything", async () => {
    const api = counter(() => undefined)
    renderApp(<Collect />, "?student=st1")

    await userEvent.type(
      await screen.findByLabelText("Amount received (৳)"),
      "3000.01"
    )
    expect(screen.getByText("Only ৳3,000.00 is owed.")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Collect" }))
    expect(api.writes()).toHaveLength(0)
    await userEvent.click(screen.getByRole("button", { name: "Pay all" }))
    expect(
      (screen.getByLabelText("Amount received (৳)") as HTMLInputElement).value
    ).toBe("3000")
  })

  it("retries a failed payment with the same key", async () => {
    let attempts = 0
    const api = counter(({ method, path }) => {
      if (method === "POST" && path === "/api/payments") {
        attempts++
        return attempts === 1 ? fail(503, "UNAVAILABLE") : ok(RECEIPT)
      }
      return undefined
    })
    renderApp(<Collect />, "?student=st1")

    await userEvent.type(
      await screen.findByLabelText("Amount received (৳)"),
      "2000"
    )
    const collect = screen.getByRole("button", { name: "Collect ৳2,000.00" })
    await userEvent.click(collect)
    await screen.findByRole("alert")
    await userEvent.click(collect)
    await screen.findByRole("heading", { name: "Receipt RCT-0001 saved" })
    const [first, second] = api.writes()
    expect(second.headers.get("Idempotency-Key")).toBe(
      first.headers.get("Idempotency-Key")
    )
  })

  it("reloads the dues when they changed at another counter", async () => {
    const api = counter(({ method, path }) =>
      method === "POST" && path === "/api/payments"
        ? fail(400, "ALLOCATION_EXCEEDS_LINE")
        : undefined
    )
    renderApp(<Collect />, "?student=st1")

    await userEvent.type(
      await screen.findByLabelText("Amount received (৳)"),
      "100"
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Collect ৳100.00" })
    )
    expect(
      await screen.findByText(/changed since the page loaded/)
    ).toBeTruthy()
    await waitFor(() =>
      expect(
        api.calls.filter((c) => c.path === "/api/invoices/statement/st1").length
      ).toBeGreaterThan(1)
    )
  })
})
