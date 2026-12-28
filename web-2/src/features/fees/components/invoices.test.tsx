import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { Invoices } from "./invoices"

afterEach(() => vi.unstubAllGlobals())

const pageOf = (items: unknown[]) =>
  ok(items, { page: 1, limit: 20, total: items.length, totalPages: 1 })

const invoice = (extra = {}) => ({
  id: "i1",
  number: "INV-0001",
  kind: "generated",
  studentId: "st1",
  student: { id: "st1", fullName: "Nusrat Jahan" },
  enrollmentId: "e1",
  enrollment: {
    id: "e1",
    schoolClass: { id: "c6", name: "Class 6" },
    section: { id: "s1", name: "A" },
  },
  period: "2026-12",
  issueDate: "2026-12-01",
  dueDate: "2026-12-10",
  status: "open",
  total: 200000,
  discountTotal: 37500,
  fineTotal: 0,
  netTotal: 162500,
  adjustedTotal: 0,
  allocatedTotal: 0,
  refundedTotal: 0,
  outstanding: 162500,
  bankReference: "1234567",
  cancelledAt: null,
  cancelReason: null,
  ...extra,
})

const lines = [
  {
    id: "l1",
    kind: "fee",
    description: "Tuition",
    feeHead: { id: "h1", name: "Tuition" },
    amount: 150000,
    discount: 37500,
    net: 112500,
    outstanding: 112500,
  },
  {
    id: "l2",
    kind: "fee",
    description: "Exam",
    feeHead: { id: "h2", name: "Exam" },
    amount: 50000,
    discount: 0,
    net: 50000,
    outstanding: 50000,
  },
]

describe("Invoices", () => {
  it("lists a month's invoices and cancels one with a reason", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/invoices") return pageOf([invoice()])
      if (path === "/api/invoices/i1") return ok(invoice({ lines }))
      if (method === "POST" && path === "/api/invoices/i1/cancel") {
        return ok(invoice({ status: "cancelled" }))
      }
      return undefined
    })
    renderApp(<Invoices />, "?period=2026-12")

    await userEvent.click(
      (await screen.findAllByRole("button", { name: "INV-0001" }))[0]
    )
    const sheet = await screen.findByRole("dialog", {
      name: "Invoice INV-0001",
    })
    const table = await within(sheet).findByRole("table", {
      name: "Lines of the invoice",
    })
    expect(
      within(table).getByRole("row", { name: /Tuition/ }).textContent
    ).toContain("-৳375.00")
    expect(sheet.textContent).toContain("৳1,625.00")
    expect(
      api.calls.find((c) => c.path === "/api/invoices")!.query.get("period")
    ).toBe("2026-12")

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Cancel invoice" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.type(within(dialog).getByLabelText("Reason"), "Left school")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel invoice" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({ reason: "Left school" })
  })

  it("lists an invoice's adjustments and asks for a correction", async () => {
    const api = mockApi(({ method, path, query }) => {
      if (path === "/api/invoices/i1") return ok(invoice({ lines }))
      if (method === "GET" && path === "/api/fee-adjustments") {
        expect(query.get("invoiceId")).toBe("i1")
        return pageOf([
          {
            id: "a1",
            type: "waiver",
            invoiceId: "i1",
            invoiceLine: { id: "l1", description: "Tuition" },
            amount: 10000,
            paidFrom: null,
            reason: "Hardship",
            status: "rejected",
            requestedByName: "Front Desk",
            decisionNote: "Not this term",
            createdAt: "2026-12-20T04:00:00.000Z",
          },
        ])
      }
      if (method === "POST" && path === "/api/fee-adjustments") {
        return ok({ id: "a2", status: "pending" }, undefined, 201)
      }
      return undefined
    })
    renderApp(<Invoices />, "?invoice=i1")

    const sheet = await screen.findByRole("dialog", {
      name: "Invoice INV-0001",
    })
    const adjustments = await within(sheet).findByRole("region", {
      name: "Adjustments",
    })
    expect(adjustments.textContent).toContain("Owes ৳100.00 less")
    expect(adjustments.textContent).toContain("Rejected")
    expect(adjustments.textContent).toContain("Note: Not this term")

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Request adjustment" })
    )
    const form = await screen.findByRole("dialog", {
      name: "Adjust invoice INV-0001",
    })
    await userEvent.selectOptions(
      within(form).getByLabelText("Invoice line"),
      "l2"
    )
    await userEvent.selectOptions(
      within(form).getByLabelText("Kind"),
      "correction"
    )
    await userEvent.selectOptions(
      within(form).getByLabelText("Change"),
      "raise"
    )
    await userEvent.type(within(form).getByLabelText("Amount (৳)"), "50")
    await userEvent.type(
      within(form).getByLabelText("Reason"),
      "Lab fee left off"
    )
    await userEvent.click(
      within(form).getByRole("button", { name: "Send for approval" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      type: "correction",
      invoiceLineId: "l2",
      amount: -5000,
      reason: "Lab fee left off",
    })
  })

  it("says why an invoice with payments can't be cancelled", async () => {
    mockApi(({ method, path }) => {
      if (path === "/api/invoices") return pageOf([invoice()])
      if (path === "/api/invoices/i1") return ok(invoice({ lines }))
      if (method === "POST") return fail(409, "INVOICE_HAS_PAYMENTS")
      return undefined
    })
    renderApp(<Invoices />, "?invoice=i1")

    const sheet = await screen.findByRole("dialog", {
      name: "Invoice INV-0001",
    })
    await userEvent.click(
      await within(sheet).findByRole("button", { name: "Cancel invoice" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.type(within(dialog).getByLabelText("Reason"), "Mistake")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel invoice" })
    )
    expect(
      await within(dialog).findByText(/Payments are recorded against/)
    ).toBeTruthy()
  })

  it("previews a month, bills it, then shows its invoices", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/invoices") return pageOf([])
      if (path === "/api/invoices/billing-runs") return ok([])
      if (path === "/api/classes") {
        return pageOf([
          { id: "c6", name: "Class 6" },
          { id: "c7", name: "Class 7" },
        ])
      }
      if (path === "/api/invoices/generate/preview") {
        return ok({
          period: "2026-11",
          academicYearId: "y1",
          classes: [
            {
              classId: "c6",
              className: "Class 6",
              students: 2,
              studentsToBill: 2,
              lines: 4,
              amount: 400000,
              discount: 37500,
              net: 362500,
            },
          ],
          totals: {
            students: 2,
            studentsToBill: 2,
            lines: 4,
            amount: 400000,
            discount: 37500,
            net: 362500,
          },
        })
      }
      if (method === "POST" && path === "/api/invoices/generate") {
        return ok({ id: "job1", status: "queued" }, undefined, 202)
      }
      if (path === "/api/jobs/job1") {
        return ok({
          id: "job1",
          status: "succeeded",
          progress: 100,
          result: { invoicesCreated: 2, linesCreated: 4 },
        })
      }
      return undefined
    })
    renderApp(<Invoices />)

    await userEvent.click(
      (await screen.findAllByRole("button", { name: "Bill a month" }))[0]
    )
    const sheet = await screen.findByRole("dialog", { name: "Bill a month" })
    fireEvent.change(within(sheet).getByLabelText("Month"), {
      target: { value: "2026-11" },
    })
    await userEvent.click(
      await within(sheet).findByRole("checkbox", { name: "Class 6" })
    )
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Preview" })
    )
    const preview = await within(sheet).findByRole("table", {
      name: "What November 2026 would bill",
    })
    expect(preview.textContent).toContain("৳3,625.00")
    expect(api.writes()[0].body).toEqual({
      period: "2026-11",
      classIds: ["c6"],
    })

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Bill 2 students" })
    )
    expect(
      await within(sheet).findByText("2 invoices made, 4 lines in all.")
    ).toBeTruthy()
    expect(api.writes()[1]).toMatchObject({
      path: "/api/invoices/generate",
      body: { period: "2026-11", classIds: ["c6"] },
    })
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Show the invoices" })
    )
    await waitFor(() =>
      expect(
        api.calls.some(
          (c) =>
            c.path === "/api/invoices" && c.query.get("period") === "2026-11"
        )
      ).toBe(true)
    )
  })
})
