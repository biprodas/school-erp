import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { MembersList } from "./members-list"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const member = (id: string, name: string, extra: object = {}) => ({
  id,
  membershipId: `m-${id}`,
  name,
  email: `${id}@school.test`,
  phone: null,
  status: "active",
  isAdmin: false,
  isOwner: false,
  emailVerifiedAt: null,
  roles: [{ id: "r-teacher", name: "teacher" }],
  canManage: true,
  canReinvite: false,
  createdAt: "2026-12-01T04:00:00.000Z",
  updatedAt: "2026-12-01T04:00:00.000Z",
  ...extra,
})
const role = (name: string, extra: object = {}) => ({
  id: `r-${name}`,
  name,
  description: null,
  permissions: ["students:read"],
  scope: "school",
  isSystem: true,
  assignable: true,
  ...extra,
})
const ROLES = [
  role("teacher", { scope: "assigned" }),
  role("accountant"),
  role("principal", { assignable: false }),
  role("guardian", { permissions: ["portal:access"] }),
]
const PEOPLE = [
  member("owner", "Olive Owner", {
    isOwner: true,
    isAdmin: true,
    canManage: false,
    roles: [{ id: "r-admin", name: "admin" }],
  }),
  member("rina", "Rina Akter", {
    roles: [
      { id: "r-teacher", name: "teacher" },
      { id: "r-guardian", name: "guardian" },
    ],
  }),
  member("pavel", "Pavel Islam", { status: "pending", canReinvite: true }),
]

const backend = (write?: (path: string) => Response, permissions?: string[]) =>
  mockApi(({ method, path }) => {
    if (method !== "GET") return write?.(path)
    if (path === "/api/auth/me" && permissions) {
      return ok({ isAdmin: false, permissions, plan: { modules: [] } })
    }
    if (path === "/api/users") return page(PEOPLE)
    if (path === "/api/roles") return ok(ROLES)
  })

async function choose(name: string, action: string) {
  const [trigger] = await screen.findAllByRole("button", {
    name: `Actions for ${name}`,
  })
  await userEvent.click(trigger!)
  await userEvent.click(await screen.findByRole("menuitem", { name: action }))
}

it("lists staff first, and offers nothing for people it may not change", async () => {
  const { calls } = backend()
  renderApp(<MembersList />)
  expect((await screen.findAllByText("Olive Owner")).length).toBeGreaterThan(0)
  expect(calls.find((c) => c.path === "/api/users")!.query.get("kind")).toBe(
    "staff"
  )
  expect(
    screen.queryByRole("button", { name: "Actions for Olive Owner" })
  ).toBeNull()

  await userEvent.selectOptions(screen.getByLabelText("People"), "all")
  await waitFor(() =>
    expect(
      calls
        .filter((c) => c.path === "/api/users")
        .at(-1)!
        .query.has("kind")
    ).toBe(false)
  )
})

it("saves roles together and keeps the portal role it doesn't show", async () => {
  const { writes } = backend()
  renderApp(<MembersList />)
  await choose("Rina Akter", "Change roles")
  const sheet = await screen.findByRole("dialog", {
    name: "Roles of Rina Akter",
  })
  await within(sheet).findByRole("checkbox", { name: /Accountant/ })
  expect(within(sheet).queryByRole("checkbox", { name: /Guardian/ })).toBeNull()
  expect(
    within(sheet)
      .getByRole("checkbox", { name: /Principal/ })
      .getAttribute("aria-disabled")
  ).toBe("true")
  await userEvent.click(
    within(sheet).getByRole("checkbox", { name: /Teacher/ })
  )
  await userEvent.click(
    within(sheet).getByRole("checkbox", { name: /Accountant/ })
  )
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Save roles" })
  )
  await waitFor(() =>
    expect(writes()).toMatchObject([
      {
        method: "PUT",
        path: "/api/users/rina/roles",
        body: { roleIds: ["r-guardian", "r-accountant"] },
      },
    ])
  )
})

it("asks before suspending, and explains a full plan", async () => {
  const { writes } = backend((path) =>
    path.endsWith("grant-admin")
      ? fail(403, "PLAN_LIMIT_REACHED")
      : ok(PEOPLE[1])
  )
  renderApp(<MembersList />)
  await choose("Rina Akter", "Suspend")
  const ask = await screen.findByRole("alertdialog")
  expect(writes()).toHaveLength(0)
  await userEvent.click(within(ask).getByRole("button", { name: "Suspend" }))
  await waitFor(() =>
    expect(writes()).toMatchObject([
      { path: "/api/users/rina", body: { status: "suspended" } },
    ])
  )
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())

  await choose("Rina Akter", "Give full access")
  const grant = await screen.findByRole("alertdialog")
  await userEvent.click(
    within(grant).getByRole("button", { name: "Give full access" })
  )
  expect(
    await within(grant).findByText(/no room for another person/)
  ).toBeTruthy()
})

it("invites with a phone and shows the one-time password once", async () => {
  const { writes } = backend(() =>
    ok({ userId: "u9", delivery: "slip", temporaryPassword: "Abc234xyzK" })
  )
  renderApp(<MembersList />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Invite someone" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Invite someone" })
  await userEvent.type(within(sheet).getByLabelText("Full name"), "Karim Mia")
  await userEvent.click(within(sheet).getByRole("button", { name: "Invite" }))
  expect(await within(sheet).findAllByRole("alert")).not.toHaveLength(0)
  expect(writes()).toHaveLength(0)

  await userEvent.type(within(sheet).getByLabelText("Phone"), "01712345678")
  await userEvent.click(
    within(sheet).getByRole("checkbox", { name: /Teacher/ })
  )
  await userEvent.click(within(sheet).getByRole("button", { name: "Invite" }))
  expect((await screen.findByLabelText("One-time password")).textContent).toBe(
    "Abc234xyzK"
  )
  expect(writes()[0]!.body).toEqual({
    name: "Karim Mia",
    phone: "01712345678",
    roleIds: ["r-teacher"],
  })
})

it("sends an invite again, and shows only what the member's keys allow", async () => {
  const keys = ["users:read", "users:create"]
  const { writes } = backend(
    () => ok({ userId: "pavel", delivery: "email" }),
    keys
  )
  renderApp(<MembersList />, "", keys)
  await choose("Pavel Islam", "Send the invite again")
  expect(
    await screen.findByText(/activation link was sent to pavel@school.test/)
  ).toBeTruthy()
  expect(writes()[0]!.path).toBe("/api/users/pavel/reinvite")
  expect(
    screen.queryByRole("button", { name: "Actions for Rina Akter" })
  ).toBeNull()
})
