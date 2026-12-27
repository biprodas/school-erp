import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { Registers } from "./registers"

afterEach(() => vi.unstubAllGlobals())

const tally = (extra = {}) => ({
  days: 1,
  present: 0,
  absent: 0,
  late: 0,
  leave: 0,
  halfDay: 0,
  percentage: null,
  ...extra,
})

describe("Registers", () => {
  it("shows the day by class and section, with sections not taken", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/attendance/reports/daily") {
        return ok({
          date: "2026-12-20",
          academicYearId: "y1",
          weekend: false,
          school: {
            ...tally({ present: 18, absent: 2, percentage: 90 }),
            enrolled: 40,
            sections: 2,
            submitted: 1,
          },
          classes: [
            {
              ...tally({ present: 18, absent: 2, percentage: 90 }),
              classId: "c6",
              className: "Class 6",
              enrolled: 40,
              submitted: 1,
              sections: [
                {
                  ...tally({ present: 18, absent: 2, percentage: 90 }),
                  sectionId: "s1",
                  sectionName: "A",
                  enrolled: 20,
                  submitted: true,
                  holiday: null,
                },
                {
                  ...tally({ days: 0 }),
                  sectionId: "s2",
                  sectionName: "B",
                  enrolled: 20,
                  submitted: false,
                  holiday: null,
                },
              ],
            },
          ],
        })
      }
      return undefined
    })
    renderApp(<Registers />, "?date=2026-12-20")

    expect(
      await screen.findByText(
        "Whole school: 90% attended · 1 of 2 sections taken"
      )
    ).toBeTruthy()
    const rowB = screen.getByRole("row", { name: /Class 6 – B/ })
    expect(within(rowB).getByText("Not taken")).toBeTruthy()
    expect(
      api.calls
        .find((c) => c.path === "/api/attendance/reports/daily")!
        .query.get("date")
    ).toBe("2026-12-20")
  })

  it("shows a section's month and starts its PDF", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/attendance/reports/monthly-register") {
        if (method === "POST") return ok({ id: "job1", status: "queued" })
        return ok({
          section: {
            id: "s1",
            name: "A",
            className: "Class 6",
            session: "2026",
          },
          month: "2026-12",
          days: [
            {
              date: "2026-12-01",
              day: 1,
              weekday: "Tue",
              off: null,
              offName: null,
              taken: true,
              attended: 1,
            },
            {
              date: "2026-12-16",
              day: 16,
              weekday: "Wed",
              off: "holiday",
              offName: "Victory Day",
              taken: false,
              attended: 0,
            },
          ],
          students: [
            {
              ...tally({ present: 0, absent: 1, percentage: 0 }),
              enrollmentId: "e1",
              rollNo: "1",
              name: "Nusrat Jahan",
              nameBn: null,
              admissionNumber: "S-1",
              cells: ["A", ""],
            },
          ],
          legend: [
            {
              symbol: "A",
              label: "Absent",
              labelBn: "অনুপস্থিত",
              countsAs: "absent",
            },
          ],
        })
      }
      if (path === "/api/jobs/job1")
        return ok({ id: "job1", status: "running", progress: 10 })
      return undefined
    })
    renderApp(<Registers />, "?tab=monthly&session=y1&section=s1&month=2026-12")

    const grid = await screen.findByRole("table", {
      name: "Register of Class 6 – A for December 2026",
    })
    const row = within(grid).getByRole("row", { name: /Nusrat Jahan/ })
    expect(within(row).getByText("0%")).toBeTruthy()
    expect(
      within(grid)
        .getByRole("columnheader", { name: /16/ })
        .getAttribute("title")
    ).toBe("Victory Day")

    await userEvent.click(screen.getByRole("button", { name: "Make PDF" }))
    expect(api.writes()[0].body).toEqual({
      sectionId: "s1",
      month: "2026-12",
      paper: "A4-landscape",
    })
  })

  it("lists students below the threshold", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/attendance/reports/defaulters") {
        return ok({
          academicYearId: "y1",
          from: "2026-01-01",
          to: "2026-12-20",
          threshold: 60,
          rows: [
            {
              ...tally({ days: 10, present: 5, absent: 5, percentage: 50 }),
              enrollmentId: "e1",
              studentId: "st1",
              admissionNumber: "S-1",
              name: "Nusrat Jahan",
              nameBn: null,
              rollNo: "1",
              classId: "c6",
              className: "Class 6",
              sectionId: "s1",
              sectionName: "A",
            },
          ],
        })
      }
      if (path === "/api/academic-years/current") return ok({ id: "y1" })
      return undefined
    })
    renderApp(<Registers />, "?tab=defaulters&threshold=60")

    expect(
      await screen.findByText(/^1 student below the threshold, /)
    ).toBeTruthy()
    expect(
      screen.getByRole("link", { name: /Nusrat Jahan/ }).getAttribute("href")
    ).toBe("/app/students/st1")
    const call = api.calls.find(
      (c) => c.path === "/api/attendance/reports/defaulters"
    )!
    expect(call.query.get("threshold")).toBe("60")
  })
})
