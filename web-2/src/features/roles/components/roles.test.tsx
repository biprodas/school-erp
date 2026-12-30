import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, renderApp } from "~/test/api"

import { getPermissionCatalog } from "../../../../../backend/src/modules/rbac/permissions.catalog"

import { RoleDetail } from "./role-detail"
import { RolesList } from "./roles-list"

const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/app/admin/roles/r1",
}))

beforeEach(() => {
  resetUnsavedChanges()
  push.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

const role = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  description: null,
  permissions: ["students:read"],
  scope: "school",
  isSystem: false,
  assignable: true,
  memberCount: 0,
  createdAt: "2026-12-01T04:00:00.000Z",
  updatedAt: "2026-12-01T04:00:00.000Z",
  ...extra,
})
const OWN = role("r1", "Exam clerk", { memberCount: 2 })
const ROLES = [
  OWN,
  role("r2", "accountant", { isSystem: true, memberCount: 1 }),
  role("r3", "admin", { isSystem: true }),
  role("r4", "guardian", { isSystem: true, permissions: ["portal:access"] }),
]

const backend = ({
  modules = ["custom_roles"],
  permissions,
  write,
}: {
  modules?: string[]
  permissions?: string[]
  write?: () => Response
} = {}) =>
  mockApi(({ method, path }) => {
    if (method !== "GET") return write?.()
    if (path === "/api/auth/me") {
      return ok({
        isAdmin: !permissions,
        permissions: permissions ?? [],
        plan: { modules },
      })
    }
    if (path === "/api/roles") return ok(ROLES)
    if (path === "/api/permissions") return ok(getPermissionCatalog())
    const found = ROLES.find((r) => path === `/api/roles/${r.id}`)
    return found ? ok(found) : undefined
  })

it("lists the school's roles apart from the built-in ones", async () => {
  backend()
  renderApp(<RolesList />)
  const own = await screen.findByRole("region", {
    name: "Your school's roles",
  })
  expect(within(own).getAllByRole("link")).toHaveLength(1)
  expect(own.textContent).toContain("2 people")
  const builtIn = screen.getByRole("region", { name: "Built-in roles" })
  expect(within(builtIn).getAllByRole("link")).toHaveLength(3)
  expect(await screen.findByRole("button", { name: "New role" })).toBeTruthy()
})

it("explains when the plan has no custom roles", async () => {
  backend({ modules: [] })
  renderApp(<RolesList />)
  expect(
    await screen.findByText(/isn't part of the school's plan/)
  ).toBeTruthy()
  expect(screen.queryByRole("button", { name: "New role" })).toBeNull()
})

it("saves changed permissions, turning viewing on with an action", async () => {
  const { writes } = backend({ write: () => ok(OWN) })
  renderApp(<RoleDetail id="r1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: /^Exams and/ })
  )
  const exams = await screen.findByRole("group", { name: "Exams" })
  await userEvent.click(within(exams).getByRole("checkbox", { name: "Add" }))
  const bar = screen.getByRole("region", { name: "Unsaved changes" })
  expect(bar.textContent).toContain("2 changes not saved")
  await userEvent.click(
    within(bar).getByRole("button", { name: "Save permissions" })
  )
  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(writes()[0]).toMatchObject({ path: "/api/roles/r1/permissions" })
  expect(
    (writes()[0]!.body as { permissions: string[] }).permissions.sort()
  ).toEqual(["exams:create", "exams:read", "students:read"])
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).toBeNull()
  )
})

it("copies a role and opens the copy; a taken name says so", async () => {
  let taken = true
  const { writes } = backend({
    write: () =>
      taken ? fail(409, "ROLE_NAME_TAKEN") : ok(role("r9", "Clerk 2")),
  })
  renderApp(<RoleDetail id="r1" />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Copy role" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Copy Exam clerk" })
  await userEvent.type(within(sheet).getByLabelText("Name"), "Clerk 2")
  const create = within(sheet).getByRole("button", { name: "Create role" })
  await userEvent.click(create)
  expect(
    await within(sheet).findByText("Another role has this name.")
  ).toBeTruthy()
  taken = false
  await userEvent.click(create)
  await waitFor(() => expect(push).toHaveBeenCalledWith("/app/admin/roles/r9"))
  expect(writes()[1]).toMatchObject({
    path: "/api/roles/r1/clone",
    body: { name: "Clerk 2" },
  })
})

it("says how many people lose a role before deleting it", async () => {
  const { writes } = backend({ write: () => ok(null) })
  renderApp(<RoleDetail id="r1" />)
  await userEvent.click(await screen.findByRole("button", { name: "Delete" }))
  const ask = await screen.findByRole("alertdialog")
  expect(ask.textContent).toContain("2 people lose this role")
  expect(writes()).toHaveLength(0)
  await userEvent.click(within(ask).getByRole("button", { name: "Delete" }))
  await waitFor(() => expect(push).toHaveBeenCalledWith("/app/admin/roles"))
  expect(writes()[0]).toMatchObject({ method: "DELETE" })
})

it.each([
  ["r3", /always has every permission/],
  ["r4", /only use the portal/],
])("only shows a fixed role (%s)", async (id, why) => {
  backend()
  renderApp(<RoleDetail id={id} />)
  expect(await screen.findByText(why)).toBeTruthy()
  expect(screen.queryByRole("checkbox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull()
})

it("turns off what the editor can't give, and hides editing from readers", async () => {
  const keys = ["roles:read", "roles:manage", "students:read"]
  backend({ permissions: keys })
  const { unmount } = renderApp(<RoleDetail id="r1" />, "", keys)
  const students = await screen.findByRole("group", { name: "Students" })
  const box = (name: string) => within(students).getByRole("checkbox", { name })
  expect(box("View").getAttribute("aria-disabled")).not.toBe("true")
  expect(box("Delete").getAttribute("aria-disabled")).toBe("true")
  unmount()

  backend({ permissions: ["roles:read"] })
  renderApp(<RoleDetail id="r1" />, "", ["roles:read"])
  expect(await screen.findByText("View")).toBeTruthy()
  expect(screen.queryByRole("checkbox")).toBeNull()
  expect(screen.queryByRole("button", { name: "Copy role" })).toBeNull()
})
