import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok, page } from "~/test/api"

import { renderConsole, SUPER_ADMIN, SUPPORT } from "../../test"
import { SchoolDetail } from "./school-detail"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(() => vi.unstubAllGlobals())

const SCHOOL = {
  id: "s1",
  name: "Padma High School",
  slug: "padma",
  status: "trial",
  type: "school",
  plan: { code: "basic", name: "Basic" },
  addOnModules: ["transport"],
  limitOverrides: { students: 300 },
  trialEndsAt: "2099-01-10T06:00:00.000Z",
  onboardingCompletedAt: null,
  district: "Rajshahi",
  activeStudentCount: 120,
  createdAt: "2026-12-01T06:00:00.000Z",
  eiin: null,
  owner: {
    userId: "u1",
    name: "Rina Akter",
    email: "rina@padma.test",
    phone: null,
    status: "pending",
    isOwner: true,
    isAdmin: true,
  },
  onTrial: true,
  effectivePlanCode: "standard",
  modules: ["sis", "transport"],
  limits: { students: 300, storageMb: 20480, users: null, admins: null },
  usage: { students: 120, storageMb: 2.4, users: 9, admins: 1 },
}
const limits = { students: null, storageMb: 5120, users: null, admins: 3 }
const plan = (code: string, name: string, modules: string[]) => ({
  id: code,
  code,
  name,
  pricePerStudent: 0,
  minFee: 0,
  currency: "BDT",
  modules,
  limits,
  schoolCount: 1,
})
const CATALOG = {
  plans: [
    plan("free", "Free", ["sis"]),
    plan("basic", "Basic", ["sis"]),
    plan("standard", "Standard", ["sis", "lms"]),
    plan("premium", "Premium", ["sis", "lms", "transport"]),
  ],
  modules: ["sis", "lms", "transport"],
  addOnModules: ["transport", "lms"],
}

const backend = (
  school: object = SCHOOL,
  write: (path: string) => Response | undefined = () => undefined
) =>
  mockApi(({ method, path }) => {
    if (method !== "GET") return write(path)
    if (path === "/api/organizations/s1/overview") return ok(school)
    if (path === "/api/platform/plans") return ok(CATALOG)
    if (path === "/api/organizations/s1/members") {
      return page([
        SCHOOL.owner,
        { ...SCHOOL.owner, userId: "u2", name: "Karim Ali", isOwner: false },
      ])
    }
  })

it("shows support the school, with only the activation link to send", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />, SUPPORT)

  await screen.findByRole("heading", { name: "Padma High School" })
  expect(screen.getByText("120 of 300")).toBeTruthy()
  expect(screen.getByText("Set for this school")).toBeTruthy()
  // Part of a megabyte counts as one.
  expect(screen.getByText("3 of 20,480")).toBeTruthy()
  expect(screen.getByText("Transport (add-on)")).toBeTruthy()
  expect(screen.getByText(/everything in Standard/)).toBeTruthy()
  expect(screen.getAllByRole("button")).toHaveLength(1)

  await userEvent.click(
    screen.getByRole("button", { name: "Send activation link again" })
  )
  await waitFor(() =>
    expect(writes().map((c) => c.path)).toEqual([
      "/api/organizations/s1/owner/activation-link",
    ])
  )
})

it("offers developers nothing to change", async () => {
  backend()
  renderConsole(<SchoolDetail id="s1" />, [
    "console:access",
    "organizations:read",
  ])
  await screen.findByRole("heading", { name: "Padma High School" })
  expect(screen.queryAllByRole("button")).toHaveLength(0)
})

it("changes the plan, with add-ons the plan has already switched off", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />, SUPER_ADMIN)
  await userEvent.click(
    await screen.findByRole("button", { name: "Change plan" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Change plan" })
  await userEvent.selectOptions(within(sheet).getByLabelText("Plan"), "premium")
  const transport = within(sheet).getByRole("checkbox", { name: /^Transport/ })
  await waitFor(() =>
    expect(transport).toHaveAttribute("aria-disabled", "true")
  )
  await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/organizations/s1/plan",
      body: { planCode: "premium", addOnModules: ["transport"] },
    })
  )
})

it("checks the days, then extends the trial", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Extend trial" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Extend trial" })
  expect(sheet.textContent).toContain("25 Jan 2099")
  const days = within(sheet).getByLabelText(/Days to add/)
  await userEvent.clear(days)
  await userEvent.type(days, "91")
  await userEvent.click(within(sheet).getByRole("button", { name: "Extend" }))
  expect(await within(sheet).findByText("Use 1 to 90 days")).toBeTruthy()
  expect(writes()).toHaveLength(0)

  await userEvent.clear(days)
  await userEvent.type(days, "৩০")
  await userEvent.click(within(sheet).getByRole("button", { name: "Extend" }))
  await waitFor(() => expect(writes()[0]?.body).toEqual({ days: 30 }))
})

it("sends only the limits that differ from the plan", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Change limits" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Change limits" })
  expect(within(sheet).getByLabelText("At most")).toHaveValue("300")
  await userEvent.selectOptions(
    within(sheet).getByLabelText("Limit: Active students"),
    "plan"
  )
  await userEvent.selectOptions(
    within(sheet).getByLabelText("Limit: Storage (MB)"),
    "unlimited"
  )
  await userEvent.selectOptions(
    within(sheet).getByLabelText("Limit: People with full access"),
    "own"
  )
  const save = within(sheet).getByRole("button", { name: "Save limits" })
  await userEvent.click(save)
  expect(await within(sheet).findByText("Enter a valid number")).toBeTruthy()
  await userEvent.type(within(sheet).getByLabelText("At most"), "5")
  await userEvent.click(save)
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      method: "PUT",
      path: "/api/organizations/s1/limits",
      body: { storageMb: null, admins: 5 },
    })
  )
  expect(writes()[0]!.body).not.toHaveProperty("students")
})

it("edits the name and kind", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit details" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Edit details" })
  const name = within(sheet).getByLabelText("School name")
  expect(name).toHaveValue("Padma High School")
  await userEvent.clear(name)
  await userEvent.type(name, " Padma College ")
  await userEvent.selectOptions(within(sheet).getByLabelText("Kind"), "college")
  await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/organizations/s1",
      body: { name: "Padma College", type: "college" },
    })
  )
})

it("suspends a school, and offers a trial only to one that had it", async () => {
  const { writes } = backend({
    ...SCHOOL,
    status: "active",
    trialEndsAt: null,
    onTrial: false,
  })
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Change status" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Change status" })
  expect(within(sheet).getByRole("radio", { name: /^Active/ })).toBeChecked()
  expect(within(sheet).queryByRole("radio", { name: /^On trial/ })).toBeNull()
  await userEvent.click(
    within(sheet).getByRole("radio", { name: /^Suspended/ })
  )
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Change status" })
  )
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/organizations/s1",
      body: { status: "suspended" },
    })
  )
})

it("hands the school to another member", async () => {
  const { writes } = backend()
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Transfer ownership" })
  )
  const sheet = await screen.findByRole("dialog", {
    name: "Transfer ownership",
  })
  await userEvent.click(
    within(sheet).getByRole("combobox", { name: "New owner" })
  )
  await userEvent.click(await screen.findByRole("option", { name: /Karim/ }))
  expect(screen.queryByRole("option", { name: /Rina/ })).toBeNull()
  await userEvent.selectOptions(
    within(sheet).getByLabelText("Rina Akter will"),
    "remove"
  )
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Transfer ownership" })
  )
  await waitFor(() =>
    expect(writes()[0]).toMatchObject({
      path: "/api/organizations/s1/transfer-ownership",
      body: { newOwnerUserId: "u2", demoteOldOwnerTo: "remove" },
    })
  )
})

it("shows the link itself only for an owner without an email", async () => {
  backend({ ...SCHOOL, owner: { ...SCHOOL.owner, email: null } }, () =>
    ok({ orgSlug: "padma", token: "t-1" })
  )
  renderConsole(<SchoolDetail id="s1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Make an activation link" })
  )
  const dialog = await screen.findByRole("dialog", { name: "Activation link" })
  expect(dialog.textContent).toContain("//padma.lvh.me")
  expect(dialog.textContent).toContain("/activate?token=t-1")
})

it("says when the school is gone", async () => {
  mockApi(({ path }) =>
    path.endsWith("/overview") ? fail(404, "NOT_FOUND") : undefined
  )
  renderConsole(<SchoolDetail id="s1" />)
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "It no longer exists"
  )
})
