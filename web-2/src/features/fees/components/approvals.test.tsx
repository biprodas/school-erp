import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { toast } from "~/components/ui/toast"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { adjustmentLimit } from "./adjustment-requests"
import { Approvals } from "./approvals"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const ADJUSTMENT = {
  id: "a1",
  type: "correction",
  invoiceId: "i1",
  invoiceLineId: "l1",
  invoiceLine: { id: "l1", description: "Tuition Fee", period: "2026-12" },
  amount: -50_000,
  paidFrom: null,
  reason: "Billed the wrong class",
  status: "pending",
  studentId: "s1",
  studentName: "Rina Akter",
  admissionNumber: "2026-0001",
  invoiceNumber: "INV-2026-12-0001",
  requestedBy: "u1",
  requestedByName: "Front Desk",
  decidedBy: null,
  decidedByName: null,
  decidedAt: null,
  decisionNote: null,
  createdAt: "2026-12-27T04:00:00.000Z",
}

const DISCOUNT = {
  id: "d1",
  studentId: "s2",
  student: { id: "s2", fullName: "Tanvir Hasan", admissionNumber: "2026-0002" },
  discountTypeId: "t1",
  discountType: { id: "t1", name: "Sibling", kind: "percent", value: 2500 },
  valueOverride: 5000,
  fromPeriod: "2027-01",
  toPeriod: null,
  status: "pending",
  reason: "Third child",
  requestedByName: "Front Desk",
  decidedByName: null,
  decidedAt: null,
  decisionNote: null,
  createdAt: "2026-12-27T04:00:00.000Z",
}

describe("adjustmentLimit", () => {
  const line = {
    outstanding: 20_000,
    allocated: 50_000,
    refunded: 10_000,
    net: 70_000,
    adjusted: 0,
  }
  it("follows the API's rules for each kind", () => {
    expect(adjustmentLimit(line, "waiver", "lower")).toBe(20_000)
    expect(adjustmentLimit(line, "correction", "lower")).toBe(20_000)
    expect(adjustmentLimit(line, "correction", "raise")).toBeNull()
    expect(adjustmentLimit(line, "refund", "lower")).toBe(40_000)
    expect(
      adjustmentLimit({ ...line, adjusted: 65_000 }, "refund", "lower")
    ).toBe(5_000)
  })
})

describe("Approvals", () => {
  it("lists waiting adjustments and approves one", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/fee-approvals/pending") {
        return ok({ adjustments: 1, discounts: 2 })
      }
      if (method === "GET" && path === "/api/fee-adjustments") {
        return page([ADJUSTMENT])
      }
      if (path === "/api/fee-adjustments/a1/approve") {
        return ok({ ...ADJUSTMENT, status: "approved" })
      }
      return undefined
    })
    const added = vi.spyOn(toast, "add")
    renderApp(<Approvals />)

    const table = await screen.findByRole("table", {
      name: "Invoice adjustments",
    })
    const row = (await within(table).findAllByRole("row"))[1]
    expect(row.textContent).toContain("Rina Akter")
    expect(row.textContent).toContain("Owes ৳500.00 more")
    expect(row.textContent).toContain("INV-2026-12-0001")
    expect(row.textContent).toContain("Asked by Front Desk")
    // Waiting ones by default.
    const list = api.calls.find((c) => c.path === "/api/fee-adjustments")!
    expect(list.query.get("status")).toBe("pending")
    expect(
      (await screen.findByRole("tab", { name: /Student discounts/ }))
        .textContent
    ).toContain("2")

    await userEvent.click(
      within(row).getByRole("button", {
        name: "Approve Correction for Rina Akter",
      })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/fee-adjustments/a1/approve",
      body: {},
    })
    await waitFor(() =>
      expect(added).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Approved" })
      )
    )
  })

  it("rejects a discount with a reason, and says when it was already decided", async () => {
    const api = mockApi(({ method, path }) => {
      if (method === "GET" && path === "/api/student-discounts") {
        return page([DISCOUNT])
      }
      if (path === "/api/student-discounts/d1/reject") {
        return fail(409, "NOT_PENDING")
      }
      return undefined
    })
    renderApp(<Approvals />, "?tab=discounts")

    const table = await screen.findByRole("table", {
      name: "Student discounts",
    })
    const row = (await within(table).findAllByRole("row"))[1]
    expect(row.textContent).toContain("Tanvir Hasan")
    expect(row.textContent).toContain("50%")
    expect(row.textContent).toContain("(instead of 25%)")
    expect(row.textContent).toContain("From January 2027")

    await userEvent.click(
      within(row).getByRole("button", {
        name: "Reject Sibling discount for Tanvir Hasan",
      })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.type(
      within(dialog).getByLabelText("Why are you rejecting it?"),
      "Only two children enrolled"
    )
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({ note: "Only two children enrolled" })
    expect(
      await within(dialog).findByText("Someone has already decided this.")
    ).toBeTruthy()
  })
})
