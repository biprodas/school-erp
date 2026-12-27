import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { Promotions } from "./promotions"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const item = (id: string, name: string, extra: object = {}) => ({
  id,
  studentId: `s-${id}`,
  student: { fullName: name, admissionNumber: `ID-${id}` },
  enrollment: { section: { name: "A" }, rollNo: "1" },
  outcome: "promote",
  toClassId: "c8",
  toClass: { name: "Class 8" },
  toSectionId: "s8a",
  toSection: { name: "A" },
  newRoll: "1",
  overridden: false,
  ...extra,
})

const BATCH = {
  id: "b1",
  status: "draft",
  fromYearId: "y1",
  toYearId: "y2",
  fromYear: { name: "2026" },
  toYear: { name: "2027" },
  schoolClass: { name: "Class 7" },
  committedAt: null,
  summary: { promote: 2, detain: 0, conditional: 0, graduate: 0 },
  items: [
    item("i1", "Rina"),
    item("i2", "Raju", { toSectionId: null, toSection: null }),
  ],
}

function api(commit = () => ok({ id: "j1" }, undefined, 202)) {
  return mockApi(({ method, path }) => {
    if (path === "/api/promotions/batches/b1" && method === "GET") {
      return ok(BATCH)
    }
    if (path === "/api/sections") {
      return page([
        { id: "s8a", name: "A", classId: "c8" },
        { id: "s8b", name: "B", classId: "c8" },
        { id: "s7a", name: "A", classId: "c7" },
      ])
    }
    if (path === "/api/promotions/batches/b1/commit") return commit()
    if (method === "PATCH") return ok(item("i1", "Rina"))
    return undefined
  })
}

describe("Promotions", () => {
  it("lists batches and opens one", async () => {
    mockApi(({ path }) =>
      path === "/api/promotions/batches" ? page([BATCH]) : undefined
    )
    renderApp(<Promotions />)
    expect(
      (await screen.findAllByRole("button", { name: "Class 7" })).length
    ).toBeGreaterThan(0)
    expect(screen.getAllByText("Draft").length).toBeGreaterThan(0)
  })

  it("changes one student's outcome and section, saved at once", async () => {
    const calls = api()
    renderApp(<Promotions />, "?batch=b1")

    expect(
      await screen.findByRole("heading", { name: "Class 7: 2026 → 2027" })
    ).toBeTruthy()
    // Only the next class's sections are offered.
    const section = await screen.findByLabelText("Next section for Rina")
    await waitFor(() =>
      expect(
        within(section)
          .getAllByRole("option")
          .map((o) => o.textContent)
      ).toEqual(["Class 8 – A", "Class 8 – B"])
    )
    await userEvent.selectOptions(section, "s8b")
    await userEvent.selectOptions(
      screen.getByLabelText("Outcome for Rina"),
      "detain"
    )

    await waitFor(() => expect(calls.writes()).toHaveLength(2))
    expect(calls.writes().map((c) => [c.method, c.path, c.body])).toEqual([
      ["PATCH", "/api/promotions/batches/b1/items/i1", { toSectionId: "s8b" }],
      ["PATCH", "/api/promotions/batches/b1/items/i1", { outcome: "detain" }],
    ])
  })

  it("marks the students to fix when the commit is refused", async () => {
    api(() =>
      fail(409, "PROMOTION_NOT_READY", {
        problems: [{ itemId: "i2", studentId: "s-i2", code: "NO_SECTION" }],
      })
    )
    renderApp(<Promotions />, "?batch=b1")

    await userEvent.click(await screen.findByRole("button", { name: "Commit" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Commit" })
    )

    expect(
      await screen.findByText(/1 student needs fixing before the commit/)
    ).toBeTruthy()
    const rows = screen.getAllByRole("row")
    const raju = rows.find((r) => r.textContent?.includes("Raju"))!
    expect(within(raju).getByText("No section")).toBeTruthy()
  })
})
