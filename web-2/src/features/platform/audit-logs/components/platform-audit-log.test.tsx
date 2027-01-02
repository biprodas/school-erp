import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { mockApi, page } from "~/test/api"

import { renderConsole, SUPPORT } from "../../test"
import { endOf, PlatformAuditLogView, startOf } from "./platform-audit-log"

afterEach(() => vi.unstubAllGlobals())

const OWNER = "00000000-0000-4000-8000-000000000001"
const entry = (id: string, action: string, extra: object = {}) => ({
  id,
  action,
  actorUserId: "a1",
  actorType: "platform",
  actorName: "Sadia",
  entityType: "organization",
  entityId: "s1",
  entityName: "Padma High School",
  orgId: "s1",
  orgName: "Padma High School",
  before: null,
  after: null,
  names: {},
  ip: "198.51.100.1",
  userAgent: null,
  createdAt: "2026-12-30T04:00:00.000Z",
  ...extra,
})
const ENTRIES = [
  entry("1", "organization.limits_changed", {
    before: { limitOverrides: null },
    after: { limitOverrides: { students: 300, admins: null } },
  }),
  entry("2", "plan.updated", {
    entityType: "plan",
    entityName: "Basic",
    orgId: null,
    orgName: null,
    before: { minFee: 100000, modules: ["sis"] },
    after: { minFee: 120000, modules: ["sis", "fees"] },
  }),
  entry("3", "organization.owner_transferred", {
    after: { ownerUserId: OWNER, previousOwner: "remove" },
    names: { [OWNER]: "Karim Ali" },
  }),
]
const backend = () =>
  mockApi(({ path }) =>
    path === "/api/platform/audit-logs" ? page(ENTRIES) : undefined
  )

const open = async (name: string) => {
  const [button] = await screen.findAllByRole("button", { name })
  await userEvent.click(button!)
  return screen.findByRole("dialog", { name })
}

it("says what changed in words", async () => {
  backend()
  renderConsole(<PlatformAuditLogView />, SUPPORT)
  const limits = await open("Limits changed")
  expect(limits.textContent).toContain("Limits of its own › Active students")
  expect(limits.textContent).toContain("300")
  expect(
    within(limits).getByRole("link", { name: "Padma High School" })
  ).toHaveAttribute("href", "/schools/s1")
  await userEvent.keyboard("{Escape}")

  const plan = await open("Plan edited")
  expect(plan.textContent).toContain("Before৳1,000")
  expect(plan.textContent).toContain("After৳1,200")
  expect(plan.textContent).toContain("AddedFees")
  await userEvent.keyboard("{Escape}")

  const owner = await open("Ownership transferred")
  expect(owner.textContent).toContain("Karim Ali")
  expect(owner.textContent).not.toContain(OWNER)
})

it("keeps to one school from its page, by day and kind", async () => {
  const { calls } = backend()
  renderConsole(<PlatformAuditLogView />, SUPPORT, "?school=s1&to=2026-12-31")
  await screen.findAllByText("Limits changed")
  const last = () => calls.at(-1)!.query
  expect(last().get("orgId")).toBe("s1")
  expect(last().get("to")).toBe("2026-12-31T18:00:00.000Z")

  await userEvent.selectOptions(screen.getByLabelText("What"), "platform")
  await waitFor(() => expect(last().get("action")).toContain("plan.updated"))
  await userEvent.click(
    screen.getByRole("button", { name: /About Padma High School/ })
  )
  await waitFor(() => expect(last().has("orgId")).toBe(false))
})

it("reads days in Dhaka", () => {
  expect(startOf("2026-12-31")).toBe("2026-12-30T18:00:00.000Z")
  expect(endOf("2026-12-31")).toBe("2026-12-31T18:00:00.000Z")
})
