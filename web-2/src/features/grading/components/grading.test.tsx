import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { GradingSetup } from "./grading-setup"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const RULES = {
  markRounding: "up",
  componentPass: true,
  failedSubjectFailsResult: true,
  fourthSubject: { enabled: true, threshold: 2 },
  gpaCap: 5,
  gpaRounding: "round",
  grace: null,
  divisions: [],
  failGrade: "F",
}
const BANDS = [
  { letter: "A+", minPercent: 80, maxPercent: 100, point: 5, isFail: false },
  { letter: "D", minPercent: 33, maxPercent: 79, point: 1, isFail: false },
  { letter: "F", minPercent: 0, maxPercent: 32, point: 0, isFail: true },
]
const system = (id: string, name: string, over: object = {}) => ({
  id,
  name,
  kind: "gpa",
  rules: RULES,
  templateCode: null,
  isDefault: false,
  items: BANDS,
  ...over,
})
const MAIN = system("s1", "Bangladesh GPA 5.0", { isDefault: true })
const OTHER = system("s2", "Primary")
const YEAR = { id: "y1", name: "2026", isCurrent: true }

const menu = async (name: string, item: string) => {
  await userEvent.click(
    await screen.findByRole("button", { name: `Actions for ${name}` })
  )
  await userEvent.click(await screen.findByRole("menuitem", { name: item }))
}

describe("grading systems", () => {
  it("adds one from a template, under a name of its own", async () => {
    const template = {
      ...MAIN,
      code: "bd-gpa-5",
      description: "SSC/HSC scale",
      scale: 5,
      bands: BANDS,
    }
    const api = mockApi(({ method, path }) => {
      if (path === "/api/grading-systems/templates") return ok([template])
      if (path === "/api/grading-systems") return ok([])
      if (method === "POST") return ok(MAIN)
      return undefined
    })
    renderApp(<GradingSetup />)
    await screen.findByText("No grading system yet")
    await userEvent.click(screen.getByRole("button", { name: "Add system" }))
    const sheet = await screen.findByRole("dialog", {
      name: "Add grading system",
    })
    await userEvent.click(
      await within(sheet).findByRole("radio", { name: /Bangladesh GPA 5.0/ })
    )
    const name = within(sheet).getByLabelText<HTMLInputElement>("Name")
    expect(name.value).toBe("Bangladesh GPA 5.0")
    await userEvent.clear(name)
    await userEvent.type(name, "Secondary")
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/grading-systems/templates/bd-gpa-5",
      body: { name: "Secondary" },
    })
  })

  it("saves a new grade with where the others now end", async () => {
    const api = mockApi(({ path }) =>
      path === "/api/grading-systems" ? ok([MAIN]) : undefined
    )
    renderApp(<GradingSetup />)
    await menu("Bangladesh GPA 5.0", "Edit grades")
    const sheet = await screen.findByRole("dialog", { name: /^Grades of/ })
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Add grade" })
    )
    await userEvent.type(within(sheet).getByLabelText("Grade 4"), "B")
    const starts = within(sheet).getAllByLabelText("From %")
    await userEvent.type(starts[3], "80")
    await userEvent.type(within(sheet).getAllByLabelText("Point")[3], "3")
    const save = within(sheet).getByRole("button", { name: "Save" })
    await userEvent.click(save)
    expect(
      await within(sheet).findByText("Another grade starts here too")
    ).toBeTruthy()
    expect(api.writes()).toHaveLength(0)

    await userEvent.clear(starts[3])
    await userEvent.type(starts[3], "50")
    await userEvent.click(save)
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      method: "PUT",
      path: "/api/grading-systems/s1/scale",
      body: {
        items: [
          BANDS[0],
          {
            letter: "B",
            minPercent: 50,
            maxPercent: 79,
            point: 3,
            isFail: false,
          },
          { ...BANDS[1], maxPercent: 49 },
          BANDS[2],
        ],
      },
    })
  })

  it("changes rules, asking for an amount only when it is used", async () => {
    const api = mockApi(({ path }) =>
      path === "/api/grading-systems" ? ok([MAIN]) : undefined
    )
    renderApp(<GradingSetup />)
    expect(
      await screen.findByText("4th subject: points above 2 are added")
    ).toBeTruthy()
    await menu("Bangladesh GPA 5.0", "Edit name and rules")
    const sheet = await screen.findByRole("dialog", { name: /^Edit Bang/ })
    await userEvent.click(
      within(sheet).getByRole("checkbox", { name: /Give grace marks/ })
    )
    await userEvent.click(
      within(sheet).getByRole("checkbox", { name: /Cap the GPA/ })
    )
    await userEvent.type(
      within(sheet).getByLabelText("At most in a subject"),
      "3"
    )
    const save = within(sheet).getByRole("button", { name: "Save" })
    await userEvent.click(save)
    expect(await within(sheet).findByText("Fill this in")).toBeTruthy()
    await userEvent.type(within(sheet).getByLabelText("At most in all"), "5")
    await userEvent.click(save)
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      name: "Bangladesh GPA 5.0",
      // Divisions are for percentage systems, so they aren't sent.
      rules: {
        ...RULES,
        gpaCap: null,
        grace: { perSubject: 3, total: 5 },
        divisions: undefined,
      },
    })
  })

  it("keeps the default, and explains why one in use stays", async () => {
    mockApi(({ method, path }) => {
      if (method === "DELETE") return fail(409, "FOREIGN_KEY_VIOLATION")
      return path === "/api/grading-systems" ? ok([OTHER, MAIN]) : undefined
    })
    renderApp(<GradingSetup />)
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Actions for Bangladesh GPA 5.0",
      })
    )
    await screen.findByRole("menuitem", { name: "Edit grades" })
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull()
    await userEvent.keyboard("{Escape}")

    await menu("Primary", "Delete")
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" })
    )
    expect(
      await within(dialog).findByText(/A class uses this system/)
    ).toBeTruthy()
  })
})

describe("class grading", () => {
  it("gives a class its own system, and takes it back to the default", async () => {
    let own: object[] = []
    const api = mockApi(({ method, path }) => {
      if (path === "/api/academic-years/current") return ok(YEAR)
      if (path === "/api/academic-years") return page([YEAR])
      if (path === "/api/classes") {
        return page([
          { id: "c1", name: "Class 1" },
          { id: "c9", name: "Class 9" },
        ])
      }
      if (path === "/api/grading-systems") return ok([MAIN, OTHER])
      if (method === "PUT") {
        own = [{ id: "g1", classId: "c1", gradingSystemId: "s2" }]
        return ok(own[0])
      }
      if (method === "DELETE") {
        own = []
        return ok(null)
      }
      return path === "/api/class-grading" ? ok(own) : undefined
    })
    renderApp(<GradingSetup />, "?tab=classes")

    const first = await screen.findByLabelText<HTMLSelectElement>("Class 1")
    expect(first.selectedOptions[0].text).toBe(
      "School default (Bangladesh GPA 5.0)"
    )
    await userEvent.selectOptions(first, "Primary")
    await waitFor(() => expect(first.disabled).toBe(false))
    expect(api.writes()[0].body).toEqual({
      academicYearId: "y1",
      classId: "c1",
      gradingSystemId: "s2",
    })
    await waitFor(() => expect(first.value).toBe("s2"))

    await userEvent.selectOptions(first, "")
    await waitFor(() => expect(first.value).toBe(""))
    expect(api.writes()[1]).toMatchObject({
      method: "DELETE",
      path: "/api/class-grading/g1",
    })
  })
})
