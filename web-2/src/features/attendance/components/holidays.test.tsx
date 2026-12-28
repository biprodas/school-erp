import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { mockApi, ok, page, renderApp } from "~/test/api"

import { Holidays } from "./holidays"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const holiday = (id: string, name: string, from: string, extra = {}) => ({
  id,
  name,
  nameBn: null,
  type: "public",
  dateFrom: from,
  dateTo: from,
  classIds: [],
  ...extra,
})

describe("Holidays", () => {
  it("lists a year's holidays by month", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/classes") {
        return page([{ id: "c6", name: "Class 6" }])
      }
      if (path === "/api/holidays") {
        return page([
          holiday("h2", "Victory Day", "2026-12-16"),
          holiday("h1", "Winter break", "2026-12-24", {
            dateTo: "2026-12-31",
            type: "school",
            classIds: ["c6"],
          }),
          holiday("h0", "Independence Day", "2026-03-26"),
        ])
      }
      return undefined
    })
    renderApp(<Holidays />, "?year=2026")

    const december = await screen.findByRole("region", {
      name: "December 2026",
    })
    expect(within(december).getAllByRole("listitem")).toHaveLength(2)
    expect(december.textContent).toContain("8 days")
    expect(december.textContent).toContain("Class 6")
    expect(screen.getByRole("region", { name: "March 2026" })).toBeTruthy()
    const call = api.calls.find((c) => c.path === "/api/holidays")!
    expect(call.query.get("from")).toBe("2026-01-01")
    expect(call.query.get("to")).toBe("2026-12-31")
  })

  it("applies the template, then adds a moon-dependent holiday's date", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/holidays/templates/bd/apply") {
        return ok({
          year: 2027,
          created: 6,
          skipped: 0,
          toConfirm: [
            { name: "Eid-ul-Fitr", nameBn: "ঈদুল ফিতর", type: "religious" },
          ],
        })
      }
      if (method === "POST" && path === "/api/holidays") {
        return ok(holiday("h9", "Eid-ul-Fitr", "2027-03-10"))
      }
      return undefined
    })
    renderApp(<Holidays />, "?year=2027")

    await userEvent.click(
      await screen.findByRole("button", { name: "Add Bangladesh holidays" })
    )
    const result = await screen.findByRole("dialog", {
      name: "Bangladesh holidays",
    })
    expect(result.textContent).toContain(
      "6 holidays added for 2027; none were already there."
    )
    await userEvent.click(
      within(result).getByRole("button", {
        name: "Add the date of Eid-ul-Fitr",
      })
    )

    const sheet = await screen.findByRole("dialog", { name: "Add holiday" })
    expect(
      (within(sheet).getByLabelText("Name") as HTMLInputElement).value
    ).toBe("Eid-ul-Fitr")
    await userEvent.type(
      within(sheet).getByLabelText("First day"),
      "2027-03-10"
    )
    await userEvent.type(
      within(sheet).getByLabelText(/^Last day/),
      "2027-03-12"
    )
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Add holiday" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(2))
    expect(api.writes()[0]).toMatchObject({ body: { year: 2027 } })
    expect(api.writes()[1].body).toEqual({
      name: "Eid-ul-Fitr",
      nameBn: "ঈদুল ফিতর",
      type: "religious",
      dateFrom: "2027-03-10",
      dateTo: "2027-03-12",
      classIds: [],
    })
  })
})
