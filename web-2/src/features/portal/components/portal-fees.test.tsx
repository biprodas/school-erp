import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { PortalFees } from "./portal-fees"

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/student/fees",
  useRouter: () => ({ replace: vi.fn() }),
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-15T06:00:00Z") })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const invoice = (period: string, extra: object = {}) => ({
  id: period,
  number: `INV-${period}`,
  period,
  dueDate: `${period}-10`,
  status: "open",
  netTotal: 140_000,
  adjustedTotal: 0,
  paid: 0,
  outstanding: 140_000,
  lines: [
    { id: "l1", description: "Tuition fee", amount: 150_000, discount: 10_000 },
  ],
  ...extra,
})
const payment = (n: number, extra: object = {}) => ({
  id: `p${n}`,
  amount: 140_000,
  applied: 140_000,
  channel: "cash",
  status: "completed",
  receivedAt: "2026-10-05T04:00:00.000Z",
  receiptId: `r${n}`,
  receiptNumber: `RCT-${n}`,
  receiptStatus: "valid",
  ...extra,
})
const FEES = {
  outstanding: 170_000,
  overdue: 30_000,
  invoices: [
    invoice("2026-10", { status: "paid", paid: 140_000, outstanding: 0 }),
    invoice("2026-11", {
      status: "partially_paid",
      paid: 100_000,
      adjustedTotal: 10_000,
      outstanding: 30_000,
    }),
    invoice("2027-01"),
  ],
  payments: [
    payment(2, { amount: 300_000, applied: 100_000 }),
    payment(1, { status: "reversed" }),
  ],
}

function backend(fees: object = FEES) {
  return mockApi(({ path, method }) => {
    if (path === "/api/portal/children") {
      return ok([
        { studentId: "s1", name: "Rafi Ahmed", nameBn: null, enrollment: null },
      ])
    }
    if (path === "/api/portal/children/s1/fees") return ok(fees)
    if (path === "/api/portal/receipts/r2/pdf" && method === "POST")
      return ok({ id: "j1", status: "queued" })
    if (path === "/api/jobs/j1") {
      return ok({
        id: "j1",
        status: "succeeded",
        progress: 100,
        downloadUrl: "https://files.test/receipt.pdf",
      })
    }
  })
}

const region = (name: string) => screen.findByRole("region", { name })

it("shows what is owed, what is late and each bill behind it", async () => {
  backend()
  renderApp(<PortalFees />)
  const summary = await region("Amount due")
  expect(summary.textContent).toContain("1,700.00")
  expect(summary.textContent).toMatch(/300\.00 is past its due date/)
  expect(summary.textContent).toMatch(/1,400\.00 is due on 10 Jan 2027/)
  expect(summary.textContent).toContain("school office")

  const bills = within(await region("To pay")).getAllByRole("listitem")
  expect(bills).toHaveLength(2)
  expect(bills[0]!.textContent).toContain("November 2026")
  expect(within(bills[0]!).getByText("Overdue")).toBeTruthy()
  expect(within(bills[1]!).queryByText("Overdue")).toBeNull()
  await userEvent.click(within(bills[0]!).getByText("November 2026"))
  const terms = within(bills[0]!)
    .getAllByRole("term")
    .map((term) => term.textContent)
  expect(terms).toEqual([
    "Tuition fee",
    "Discount",
    "Waived or corrected",
    "Paid",
    "Left to pay",
  ])
  expect((await region("Paid bills")).textContent).toContain("October 2026")
})

it("lists payments, and makes a receipt to download", async () => {
  const { writes } = backend()
  renderApp(<PortalFees />)
  const payments = await region("Payments")
  const [shared, reversed] = within(payments).getAllByRole("listitem")
  expect(shared!.textContent).toMatch(/Part of a payment of .*3,000\.00/)
  expect(within(reversed!).getByText("Cancelled")).toBeTruthy()
  expect(within(reversed!).queryByRole("button")).toBeNull()

  await userEvent.click(
    within(shared!).getByRole("button", { name: "Receipt RCT-2" })
  )
  expect(await screen.findByRole("button", { name: "Download" })).toBeTruthy()
  expect(writes()).toMatchObject([
    { path: "/api/portal/receipts/r2/pdf", body: { paper: "A4" } },
  ])
})

it("shows a long history a part at a time", async () => {
  backend({
    ...FEES,
    payments: Array.from({ length: 9 }, (_, i) => payment(i + 1)),
  })
  renderApp(<PortalFees />)
  const payments = await region("Payments")
  expect(within(payments).getAllByRole("listitem")).toHaveLength(6)
  await userEvent.click(
    within(payments).getByRole("button", { name: "Show all 9" })
  )
  expect(within(payments).getAllByRole("listitem")).toHaveLength(9)
})

it("says when nothing is owed or paid yet", async () => {
  backend({ outstanding: 0, overdue: 0, invoices: [], payments: [] })
  renderApp(<PortalFees />)
  expect(await screen.findByText("Nothing due")).toBeTruthy()
  expect(screen.getByText("No payments yet.")).toBeTruthy()
  expect(screen.queryByText(/school office/)).toBeNull()
})
