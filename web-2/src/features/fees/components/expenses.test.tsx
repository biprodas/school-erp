import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { Expenses } from "./expenses"

beforeEach(() => resetUnsavedChanges())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const CATEGORIES = [
  { id: "c1", name: "Stationery", isActive: true },
  { id: "c2", name: "Old repairs", isActive: false },
]

const EXPENSE = {
  id: "x1",
  voucherNo: "EXP-2026-00001",
  categoryId: "c1",
  category: CATEGORIES[0],
  amount: 25_000,
  paidFrom: "cash",
  date: "2026-12-20",
  note: "Exam papers",
  attachmentFileIds: ["f1"],
  createdByName: "Head Clerk",
  createdAt: "2026-12-20T04:00:00.000Z",
  voidedAt: null,
  voidedByName: null,
  voidReason: null,
}

describe("Expenses", () => {
  it("records a voucher with a bill, uploading it first", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/expenses/categories") return ok(CATEGORIES)
      if (method === "POST" && path === "/api/expenses/attachments") {
        return ok({ fileId: "f9" }, undefined, 201)
      }
      if (method === "POST" && path === "/api/expenses") {
        return ok({ ...EXPENSE, id: "x2", voucherNo: "EXP-2026-00002" })
      }
      return undefined
    })
    renderApp(<Expenses />)

    await userEvent.click(
      (await screen.findAllByRole("button", { name: "Record expense" }))[0]
    )
    const form = await screen.findByRole("dialog", { name: "Record expense" })
    const category = within(form).getByLabelText("Category")
    // Only categories in use can be chosen.
    await waitFor(() =>
      expect(within(category).getAllByRole("option")).toHaveLength(1)
    )
    await userEvent.type(within(form).getByLabelText("Amount (৳)"), "1,250.50")
    await userEvent.selectOptions(
      within(form).getByLabelText("Paid from"),
      "bank"
    )
    await userEvent.type(
      within(form).getByLabelText("Note (optional)"),
      "Printer toner"
    )
    await userEvent.upload(
      within(form).getByLabelText("Bills and receipts"),
      new File(["%PDF-1.4"], "toner.pdf", { type: "application/pdf" })
    )
    expect(within(form).getByText("1 file chosen")).toBeTruthy()
    await userEvent.click(within(form).getByRole("button", { name: "Record" }))

    await waitFor(() => expect(api.writes()).toHaveLength(2))
    expect(api.writes()[0].path).toBe("/api/expenses/attachments")
    expect(api.writes()[1]).toMatchObject({
      path: "/api/expenses",
      body: {
        categoryId: "c1",
        amount: 125_050,
        paidFrom: "bank",
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        note: "Printer toner",
        attachmentFileIds: ["f9"],
      },
    })
  })

  it("filters vouchers and voids one with a reason", async () => {
    let voided = false
    const api = mockApi(({ method, path }) => {
      if (path === "/api/expenses/categories") return ok(CATEGORIES)
      if (method === "GET" && path === "/api/expenses") return page([EXPENSE])
      if (path === "/api/expenses/x1") {
        return ok({
          ...EXPENSE,
          ...(voided && {
            voidedAt: "2026-12-28T05:00:00.000Z",
            voidedByName: "Accountant",
            voidReason: "Entered twice",
          }),
          attachments: [
            {
              fileId: "f1",
              name: "bill.png",
              mime: "image/png",
              size: 100,
              url: "https://files.test/bill.png",
            },
          ],
        })
      }
      if (path === "/api/expenses/x1/void") {
        voided = true
        return ok({ ...EXPENSE, voidedAt: "2026-12-28T05:00:00.000Z" })
      }
      return undefined
    })
    renderApp(<Expenses />, "?account=cash&status=active&expense=x1")

    const sheet = await screen.findByRole("dialog", {
      name: "Voucher EXP-2026-00001",
    })
    expect(
      await within(sheet).findByRole("link", { name: "bill.png" })
    ).toHaveProperty("href", "https://files.test/bill.png")
    expect(sheet.textContent).toContain("Head Clerk")
    const list = api.calls.find((c) => c.path === "/api/expenses")!
    expect(Object.fromEntries(list.query)).toMatchObject({
      paidFrom: "cash",
      status: "active",
    })

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Void voucher" })
    )
    const confirm = await screen.findByRole("alertdialog")
    expect(confirm.textContent).toContain(
      "৳250.00 goes back into the Cash book today"
    )
    await userEvent.type(
      within(confirm).getByLabelText("Reason"),
      "Entered twice"
    )
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Void voucher" })
    )
    await waitFor(() =>
      expect(api.writes()[0]).toMatchObject({
        path: "/api/expenses/x1/void",
        body: { reason: "Entered twice" },
      })
    )
    expect(
      await within(sheet).findByText(/by Accountant: Entered twice/)
    ).toBeTruthy()
  })

  it("adds, renames and retires categories", async () => {
    const api = mockApi(({ method, path }) => {
      if (method === "GET" && path === "/api/expenses/categories") {
        return ok(CATEGORIES)
      }
      if (method === "POST" && path === "/api/expenses/categories") {
        return fail(409, "EXPENSE_CATEGORY_EXISTS")
      }
      return undefined
    })
    renderApp(<Expenses />)

    await userEvent.click(
      await screen.findByRole("button", { name: "Categories" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Categories" })
    await userEvent.type(
      within(sheet).getByLabelText("New category"),
      "Stationery"
    )
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    expect(
      await within(sheet).findByText("A category already has that name.")
    ).toBeTruthy()

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Rename Stationery" })
    )
    const name = within(sheet).getByRole("textbox", {
      name: "Rename Stationery",
    })
    await userEvent.clear(name)
    await userEvent.type(name, "Office supplies")
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
    await userEvent.click(
      within(sheet).getByRole("switch", { name: "Old repairs in use" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(3))
    expect(api.writes()[1]).toMatchObject({
      method: "PATCH",
      path: "/api/expenses/categories/c1",
      body: { name: "Office supplies" },
    })
    expect(api.writes()[2]).toMatchObject({
      path: "/api/expenses/categories/c2",
      body: { isActive: true },
    })
  })
})
