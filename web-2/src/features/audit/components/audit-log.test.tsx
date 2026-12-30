import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { mockApi, page, renderApp } from "~/test/api"

import { AuditLog } from "./audit-log"

afterEach(() => vi.unstubAllGlobals())

const RINA = "00000000-0000-4000-8000-000000000001"
const RAFI = "00000000-0000-4000-8000-000000000002"
const ROLE = "00000000-0000-4000-8000-000000000003"
const CELL = "00000000-0000-4000-8000-000000000004"

const entry = (id: string, action: string, extra: object = {}) => ({
  id,
  action,
  actorUserId: RINA,
  actorType: "user",
  actorName: "Rina Akter",
  entityType: null,
  entityId: null,
  entityName: null,
  before: null,
  after: null,
  names: {},
  ip: "198.51.100.1",
  userAgent: null,
  createdAt: "2026-12-30T04:00:00.000Z",
  ...extra,
})
const ENTRIES = [
  entry("1", "role.updated", {
    entityType: "role",
    entityId: ROLE,
    entityName: "Fee clerk",
    before: { name: "Fee clerk", permissions: ["students:read"] },
    after: { name: "Fee clerk", permissions: ["fees:collect"] },
  }),
  entry("2", "marks.changed", {
    entityType: "mark_sheet",
    entityId: "s1",
    entityName: "Half yearly · Bangla · Six A",
    before: { [`${RAFI}:${CELL}`]: 40 },
    after: { [`${RAFI}:${CELL}`]: 45 },
    names: { [RAFI]: "Rafi Ahmed", [CELL]: "mcq" },
  }),
  entry("3", "payment.recorded", {
    actorUserId: null,
    actorName: null,
    actorType: "system",
    after: { amount: 20000, channel: "cash" },
  }),
  entry("4", "auth.login_failed", { actorUserId: null, actorName: null }),
]

const backend = () =>
  mockApi(({ path }) =>
    path === "/api/audit-logs" ? page(ENTRIES) : undefined
  )
const last = (calls: { path: string; query: URLSearchParams }[]) =>
  calls.filter((c) => c.path === "/api/audit-logs").at(-1)!.query

async function open(name: string) {
  const [button] = await screen.findAllByRole("button", { name })
  await userEvent.click(button!)
  return screen.findByRole("dialog", { name })
}

it("shows what changed in words, and only what changed", async () => {
  backend()
  renderApp(<AuditLog />)
  const role = await open("Role changed")
  expect(within(role).getByText("Fees: Collect")).toBeTruthy()
  expect(within(role).getByText("Students: View")).toBeTruthy()
  expect(within(role).queryByText("Name")).toBeNull()
  await userEvent.keyboard("{Escape}")

  const marks = await open("Marks changed")
  expect(within(marks).getByText(/^Rafi Ahmed · /)).toBeTruthy()
  expect(marks.textContent).toContain("Before40")
  expect(marks.textContent).toContain("After45")
  expect(marks.textContent).not.toContain(RAFI)
  await userEvent.keyboard("{Escape}")

  const payment = await open("Payment recorded")
  expect(payment.textContent).toContain("200.00")
  expect(within(payment).getByText("Cash")).toBeTruthy()
  expect(within(payment).getByText("Automatic")).toBeTruthy()
  expect(screen.getAllByText("Unknown person").length).toBeGreaterThan(0)
})

it("filters by a whole area, and by the person of an entry", async () => {
  const { calls } = backend()
  renderApp(<AuditLog />)
  await screen.findAllByText("Role changed")
  await userEvent.selectOptions(screen.getByLabelText("What"), "attendance")
  await waitFor(() =>
    expect(last(calls).get("action")).toBe(
      "attendance.corrected,student_leave.approved,student_leave.rejected"
    )
  )
  const role = await open("Role changed")
  await userEvent.click(
    within(role).getByRole("button", { name: "Everything by this person" })
  )
  await waitFor(() => expect(last(calls).get("actorUserId")).toBe(RINA))
  expect(last(calls).has("action")).toBe(false)
  await userEvent.click(
    await screen.findByRole("button", { name: /By Rina Akter/ })
  )
  await waitFor(() => expect(last(calls).has("actorUserId")).toBe(false))

  const again = await open("Role changed")
  await userEvent.click(
    within(again).getByRole("button", { name: "Everything about this" })
  )
  await waitFor(() => expect(last(calls).get("entityId")).toBe(ROLE))
  expect(last(calls).get("entityType")).toBe("role")
})

it("is closed to anyone without the permission", () => {
  const { calls } = backend()
  renderApp(<AuditLog />, "", ["roles:read"])
  expect(screen.getByText("You can't see this")).toBeTruthy()
  expect(calls.filter((c) => c.path === "/api/audit-logs")).toHaveLength(0)
})
