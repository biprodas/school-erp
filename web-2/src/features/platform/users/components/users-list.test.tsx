import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok, page } from "~/test/api"

import { renderConsole, SUPER_ADMIN } from "../../test"
import { PlatformUsersList } from "./users-list"

afterEach(() => vi.unstubAllGlobals())

const user = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  email: `${id}@platform.test`,
  phone: null,
  platformRole: "support",
  status: "active",
  createdAt: "2026-12-01T06:00:00.000Z",
  ...extra,
})
const USERS = [
  user("me", "Biplob", { platformRole: "super_admin" }),
  user("u2", "Sadia", { platformRole: "super_admin" }),
  user("u3", "Tareq"),
]
const backend = (write: () => Response | undefined = () => undefined) =>
  mockApi(({ method, path }) =>
    method !== "GET"
      ? write()
      : path === "/api/platform/users"
        ? page(USERS)
        : undefined
  )

const choose = async (name: string, item: string) => {
  const [menu] = await screen.findAllByRole("button", {
    name: `Actions for ${name}`,
  })
  await userEvent.click(menu!)
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
}

it("lists the team first, and offers nothing on yourself", async () => {
  const { calls } = backend()
  renderConsole(<PlatformUsersList />)
  await screen.findAllByText("Biplob (you)")
  expect(calls[0]!.query.get("kind")).toBe("staff")
  expect(
    screen.queryByRole("button", { name: /Actions for Biplob/ })
  ).toBeNull()
  expect(screen.getByText(/one active super admin always stays/)).toBeTruthy()

  await userEvent.selectOptions(screen.getByLabelText("Who"), "all")
  await waitFor(() => expect(calls.at(-1)!.query.has("kind")).toBe(false))
})

it("is read-only for an admin", async () => {
  backend()
  renderConsole(
    <PlatformUsersList />,
    SUPER_ADMIN.filter((key) => key !== "platform_users:manage")
  )
  await screen.findAllByText("Sadia")
  expect(screen.queryByRole("button", { name: /Actions for/ })).toBeNull()
  expect(screen.queryByRole("button", { name: "Add a person" })).toBeNull()
})

it("changes a role, and says why the last super admin stays", async () => {
  const { writes } = backend(() => fail(409, "LAST_SUPER_ADMIN"))
  renderConsole(<PlatformUsersList />)
  await choose("Sadia", "Change role")
  const sheet = await screen.findByRole("dialog", { name: "Role of Sadia" })
  await userEvent.click(within(sheet).getByRole("radio", { name: /^Admin/ }))
  await userEvent.click(within(sheet).getByRole("button", { name: "Save" }))
  expect(
    await within(sheet).findByText(/the last active super admin/)
  ).toBeTruthy()
  expect(writes()[0]).toMatchObject({
    method: "PATCH",
    path: "/api/platform/users/u2",
    body: { platformRole: "admin" },
  })
})

it("takes someone off the team without deleting their account", async () => {
  const { writes } = backend()
  renderConsole(<PlatformUsersList />)
  await choose("Tareq", "Remove from the team")
  const dialog = await screen.findByRole("alertdialog")
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Remove from the team" })
  )
  await waitFor(() =>
    expect(writes()).toMatchObject([
      {
        method: "PATCH",
        path: "/api/platform/users/u3",
        body: { platformRole: "user" },
      },
    ])
  )
})

it("adds someone and shows their temporary password once", async () => {
  const { writes } = backend(() =>
    ok({ ...user("u9", "Nadia"), temporaryPassword: "Kx7mPq2RtA" })
  )
  renderConsole(<PlatformUsersList />)
  await userEvent.click(
    await screen.findByRole("button", { name: "Add a person" })
  )
  const sheet = await screen.findByRole("dialog", { name: "Add a person" })
  await userEvent.type(within(sheet).getByLabelText("Name"), "Nadia")
  await userEvent.type(
    within(sheet).getByLabelText("Email"),
    "u9@platform.test"
  )
  await userEvent.click(
    within(sheet).getByRole("button", { name: "Add a person" })
  )
  const dialog = await screen.findByRole("dialog", { name: "Person added" })
  expect(within(dialog).getByText("Kx7mPq2RtA")).toBeTruthy()
  expect(writes()[0]!.body).toEqual({
    name: "Nadia",
    email: "u9@platform.test",
    platformRole: "support",
  })
  await userEvent.click(within(dialog).getByRole("button", { name: "Done" }))
  await waitFor(() => expect(screen.queryByText("Kx7mPq2RtA")).toBeNull())
})
