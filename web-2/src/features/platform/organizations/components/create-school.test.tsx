import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok } from "~/test/api"

import { renderConsole, SUPPORT } from "../../test"
import { SchoolsList } from "./schools-list"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
beforeEach(() => push.mockClear())
afterEach(() => vi.unstubAllGlobals())

const backend = (create: () => Response) =>
  mockApi(({ method, path, query }) => {
    if (path === "/api/public/slugs/check") {
      return ok({ slug: query.get("slug"), available: true, suggestions: [] })
    }
    if (method === "POST" && path === "/api/organizations") return create()
  })

async function openSheet() {
  await userEvent.click(
    await screen.findByRole("button", { name: "New school" })
  )
  const sheet = await screen.findByRole("dialog", { name: "New school" })
  return {
    sheet: within(sheet),
    submit: () =>
      userEvent.click(
        within(sheet).getByRole("button", { name: "Create school" })
      ),
  }
}

it("creates a school on a trial with its owner, then opens it", async () => {
  const { writes } = backend(() => ok({ id: "s9", name: "Padma High" }))
  renderConsole(<SchoolsList />)
  const { sheet, submit } = await openSheet()

  await submit()
  expect(await sheet.findByText("School name is required")).toBeTruthy()
  expect(sheet.getByText("Give a phone or an email")).toBeTruthy()
  expect(writes()).toHaveLength(0)

  await userEvent.type(sheet.getByLabelText("School name"), "Padma High")
  expect(sheet.getByLabelText("Web address")).toHaveValue("padma-high")
  await userEvent.selectOptions(sheet.getByLabelText("Kind"), "college")
  await userEvent.type(sheet.getByLabelText("Name"), "Rina Akter")
  await userEvent.type(sheet.getByLabelText("Email"), "rina@padma.test")
  await submit()
  await waitFor(() =>
    expect(writes()[0]?.body).toEqual({
      name: "Padma High",
      slug: "padma-high",
      type: "college",
      planCode: "free",
      trialDays: 30,
      owner: { name: "Rina Akter", email: "rina@padma.test" },
    })
  )
  await waitFor(() => expect(push).toHaveBeenCalledWith("/schools/s9"))
})

it("keeps a typed address, skips the trial, and says when it was taken", async () => {
  const { writes } = backend(() => fail(409, "SLUG_TAKEN"))
  renderConsole(<SchoolsList />)
  const { sheet, submit } = await openSheet()

  await userEvent.type(sheet.getByLabelText("Web address"), "padma")
  await userEvent.type(sheet.getByLabelText("School name"), "Padma High")
  expect(sheet.getByLabelText("Web address")).toHaveValue("padma")
  // Days left unusable don't matter without a trial.
  await userEvent.clear(sheet.getByLabelText(/Trial length/))
  await userEvent.selectOptions(sheet.getByLabelText("Starts"), "active")
  await userEvent.type(sheet.getByLabelText("Name"), "Rina Akter")
  await userEvent.type(sheet.getByLabelText("Phone number"), "01712345678")
  await submit()

  expect(
    await sheet.findByText("This address is taken. Try another.")
  ).toBeTruthy()
  expect(writes()[0]?.body).toEqual({
    name: "Padma High",
    slug: "padma",
    type: "school",
    planCode: "free",
    owner: { name: "Rina Akter", phone: "01712345678" },
  })
  expect(push).not.toHaveBeenCalled()
})

it("offers support no new school", async () => {
  backend(() => ok({}))
  renderConsole(<SchoolsList />, SUPPORT)
  await screen.findByText("No schools yet")
  expect(screen.queryByRole("button", { name: "New school" })).toBeNull()
})
