import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { mockApi, ok } from "~/test/api"

import { renderConsole, SUPPORT } from "../../test"
import { PlansView } from "./plans-view"

afterEach(() => vi.unstubAllGlobals())

const BASIC = {
  id: "p1",
  code: "basic",
  name: "Basic",
  pricePerStudent: 1550,
  minFee: 100000,
  currency: "BDT",
  modules: ["sis", "fees"],
  limits: { students: null, storageMb: 5120, users: null, admins: 3 },
  schoolCount: 4,
}
const backend = () =>
  mockApi(({ method, path }) =>
    method === "GET" && path === "/api/platform/plans"
      ? ok({ plans: [BASIC], modules: [], addOnModules: [] })
      : undefined
  )

it("shows plans to support, who can't edit them", async () => {
  backend()
  renderConsole(<PlansView />, SUPPORT)
  await screen.findByRole("heading", { name: "Basic" })
  expect(screen.getByText("৳15.50")).toBeTruthy()
  expect(screen.getByText("৳1,000")).toBeTruthy()
  expect(screen.getByText("4 schools")).toBeTruthy()
  expect(screen.getByText(/Only super admins/)).toBeTruthy()
  expect(screen.queryByRole("button")).toBeNull()
})

it("saves price, limits and modules, an empty limit as none", async () => {
  const { writes } = backend()
  renderConsole(<PlansView />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit Basic" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Edit Basic" })
  expect(sheet.textContent).toContain("the 4 schools on the plan")
  const price = within(sheet).getByLabelText("Per student, per month")
  await userEvent.clear(price)
  await userEvent.type(price, "20.25")
  await userEvent.clear(within(sheet).getByLabelText("People with full access"))
  await userEvent.type(within(sheet).getByLabelText("Active students"), "1,200")
  await userEvent.click(within(sheet).getByRole("checkbox", { name: "Fees" }))
  await userEvent.click(
    within(sheet).getByRole("checkbox", { name: "Attendance" })
  )
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Save plan" })
  )
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/platform/plans/basic",
      body: {
        name: "Basic",
        pricePerStudent: 2025,
        minFee: 100000,
        modules: ["sis", "attendance"],
        limits: { students: 1200, storageMb: 5120, users: null, admins: null },
      },
    })
  )
})
