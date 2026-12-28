import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { StudentImport } from "./student-import"

afterEach(() => vi.unstubAllGlobals())

const row = (
  n: number,
  firstName: string,
  status: string,
  errors: object[] = [],
  result?: object
) => ({
  row: n,
  values: { firstName, lastName: "Akter" },
  status,
  errors,
  ...(result && { result }),
})

describe("StudentImport", () => {
  it("uploads the template for the current session", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/academic-years/current") {
        return ok({ id: "y1", name: "2026" })
      }
      if (method === "POST" && path === "/api/imports") {
        return ok({ import: { id: "i1" }, job: { id: "j1" } }, undefined, 202)
      }
      if (path === "/api/imports/i1") {
        return ok({ id: "i1", status: "validating", rows: [], totals: null })
      }
      if (path === "/api/jobs/j1") return ok({ id: "j1", status: "running" })
      return undefined
    })
    renderApp(<StudentImport />)

    expect(
      screen
        .getByRole("link", { name: /Download the template/ })
        .getAttribute("href")
    ).toBe("/api/imports/templates/students")
    await userEvent.click(
      screen.getByRole("radio", { name: /save the good rows/ })
    )
    const file = new File(["x"], "students.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    await waitFor(() =>
      expect(
        (screen.getByLabelText(/filled template/) as HTMLInputElement).disabled
      ).toBe(false)
    )
    await userEvent.upload(screen.getByLabelText(/filled template/), file)

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    const form = api.writes()[0].body as FormData
    expect(form.get("type")).toBe("students")
    expect(form.get("mode")).toBe("valid_only")
    expect(form.get("academicYearId")).toBe("y1")
    expect((form.get("file") as File).name).toBe("students.xlsx")
    expect(await screen.findByText("Checking the rows")).toBeTruthy()
  })

  it("shows row problems by row number and imports the ready rows", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/imports/i1" && method === "GET") {
        return ok({
          id: "i1",
          status: "validated",
          mode: "all_or_nothing",
          totals: { rows: 2, valid: 1, invalid: 1 },
          failure: null,
          rows: [
            row(2, "Rina", "valid"),
            row(3, "Mina", "invalid", [
              {
                row: 3,
                column: "Class",
                code: "UNKNOWN_CLASS",
                message: 'No class "Class 99"',
              },
            ]),
          ],
        })
      }
      if (method === "POST") return ok({ id: "j2" }, undefined, 202)
      return undefined
    })
    renderApp(<StudentImport />, "?import=i1")

    expect(
      await screen.findByText("2 rows: 1 ready, 1 with problems.")
    ).toBeTruthy()
    const problems = screen.getByRole("table", { name: "Rows with problems" })
    expect(problems.textContent).toContain("3")
    expect(problems.textContent).toContain("Mina Akter")
    expect(problems.textContent).toContain('No class "Class 99"')
    expect(
      screen.queryByRole("button", { name: /Import 1 student/ })
    ).toBeNull()

    await userEvent.click(
      screen.getByRole("button", { name: "Import the 1 ready row only" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/imports/i1/commit",
      body: { mode: "valid_only" },
    })
  })

  it("lists the students added", async () => {
    mockApi(({ path }) =>
      path === "/api/imports/i1"
        ? ok({
            id: "i1",
            status: "done",
            totals: { rows: 1, valid: 1, invalid: 0, committed: 1, skipped: 0 },
            rows: [
              row(2, "Rina", "committed", [], {
                studentId: "s9",
                admissionNumber: "2026-009",
              }),
            ],
          })
        : undefined
    )
    renderApp(<StudentImport />, "?import=i1")

    expect(
      await screen.findByText("1 students added, 0 rows skipped.")
    ).toBeTruthy()
    expect(
      screen.getByRole("link", { name: "Rina Akter" }).getAttribute("href")
    ).toBe("/app/students/s9")
  })
})
