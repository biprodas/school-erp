import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, renderApp } from "~/test/api"

import { FeeSetup } from "./fee-setup"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const head = (id: string, name: string, frequency = "monthly") => ({
  id,
  name,
  nameBn: null,
  frequency,
  isActive: true,
  sortOrder: 0,
})
const HEADS = [head("h1", "Tuition"), head("h2", "Exam", "yearly")]

describe("FeeSetup", () => {
  it("explains a fee head that can't be deleted", async () => {
    mockApi(({ method, path }) => {
      if (path === "/api/fee-heads") return ok(HEADS)
      if (method === "DELETE" && path === "/api/fee-heads/h1") {
        return fail(409, "FOREIGN_KEY_VIOLATION")
      }
      return undefined
    })
    renderApp(<FeeSetup />)

    const list = await screen.findByRole("list", { name: "Fee heads" })
    expect(within(list).getByText("Yearly")).toBeTruthy()
    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Tuition" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" })
    )
    expect(
      await within(dialog).findByText(/Class fees or invoices use this head/)
    ).toBeTruthy()
  })

  it("adds a class's fees with amounts typed in taka", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/fee-heads") return ok(HEADS)
      if (path === "/api/fee-structures") {
        return method === "POST" ? ok({ id: "fs1" }) : ok([])
      }
      if (path === "/api/classes") {
        return ok([{ id: "c6", name: "Class 6" }], {
          page: 1,
          limit: 100,
          total: 1,
          totalPages: 1,
        })
      }
      return undefined
    })
    renderApp(<FeeSetup />, "?tab=structures&session=y1&class=c6")

    await userEvent.click(
      await screen.findByRole("button", { name: "Add class fees" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Add class fees" })
    await userEvent.type(within(sheet).getByLabelText("Name"), "Class 6 fees")
    await userEvent.selectOptions(
      within(sheet).getByLabelText("Fee head"),
      "h1"
    )
    await userEvent.type(within(sheet).getByLabelText("Amount (৳)"), "1,500.5")
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Add fee head" })
    )
    const heads = within(sheet).getAllByLabelText("Fee head")
    const amounts = within(sheet).getAllByLabelText("Amount (৳)")
    await userEvent.selectOptions(heads[1], "h2")
    await userEvent.type(amounts[1], "৳ ২০০")
    expect(within(sheet).getByText("Total: ৳1,700.50")).toBeTruthy()
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      name: "Class 6 fees",
      academicYearId: "y1",
      classId: "c6",
      effectiveTo: null,
      items: [
        { feeHeadId: "h1", amount: 150050, dueDay: null },
        { feeHeadId: "h2", amount: 20000, dueDay: null },
      ],
    })
  })

  it("refuses the same fee head twice", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/fee-heads") return ok(HEADS)
      if (path === "/api/fee-structures") return ok([])
      return undefined
    })
    renderApp(<FeeSetup />, "?tab=structures&session=y1&class=c6")

    await userEvent.click(
      await screen.findByRole("button", { name: "Add class fees" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Add class fees" })
    await userEvent.type(within(sheet).getByLabelText("Name"), "Fees")
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Add fee head" })
    )
    for (const [i, select] of within(sheet)
      .getAllByLabelText("Fee head")
      .entries()) {
      await userEvent.selectOptions(select, "h1")
      await userEvent.type(
        within(sheet).getAllByLabelText("Amount (৳)")[i],
        "10"
      )
    }
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    expect(
      await within(sheet).findByText("Each part can be used once")
    ).toBeTruthy()
    expect(api.writes()).toHaveLength(0)
  })

  it("sends a percentage discount in basis points", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/fee-heads") return ok(HEADS)
      if (path === "/api/discount-types") {
        return method === "POST" ? ok({ id: "d1" }) : ok([])
      }
      return undefined
    })
    renderApp(<FeeSetup />, "?tab=discounts")

    await userEvent.click(
      await screen.findByRole("button", { name: "Add discount" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Add discount" })
    await userEvent.type(within(sheet).getByLabelText("Name"), "Sibling")
    await userEvent.selectOptions(
      within(sheet).getByLabelText("Kind"),
      "sibling"
    )
    await userEvent.type(within(sheet).getByLabelText("Percent off"), "12.5")
    await userEvent.click(
      within(sheet).getByRole("checkbox", { name: "Tuition" })
    )
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      name: "Sibling",
      code: "sibling",
      kind: "percent",
      value: 1250,
      appliesToHeadIds: ["h1"],
      isActive: true,
    })
  })

  it("saves the billing days", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/settings" && method === "GET") {
        return ok({
          fees: {
            billingDay: 1,
            dueDay: 10,
            graceDays: 5,
            reminderDays: [3],
            blockResultsOnDues: false,
          },
        })
      }
      return undefined
    })
    renderApp(<FeeSetup />, "?tab=billing")

    const due = await screen.findByLabelText("Due day")
    await waitFor(() => expect((due as HTMLInputElement).value).toBe("10"))
    await userEvent.clear(due)
    await userEvent.type(due, "15")
    const reminders = screen.getByLabelText(
      "Reminders, days after the due date"
    )
    await userEvent.clear(reminders)
    await userEvent.type(reminders, "15, 3")
    await userEvent.click(
      screen.getByRole("button", { name: "Save billing days" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/settings/fees",
      body: {
        billingDay: 1,
        dueDay: 15,
        graceDays: 5,
        reminderDays: [3, 15],
        blockResultsOnDues: false,
      },
    })
  })
})
