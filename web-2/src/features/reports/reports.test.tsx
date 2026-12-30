import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Results } from "~/features/exams/components/results"
import { FeeReports } from "~/features/fees/components/fee-reports"
import { mockApi, ok, renderApp } from "~/test/api"

import { ReportsHub } from "./reports-hub"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app/reports",
}))
afterEach(() => vi.unstubAllGlobals())

describe("the reports page", () => {
  it("lists only the areas the user may read", () => {
    mockApi(() => undefined)
    renderApp(<ReportsHub />, "", ["attendance:read", "students:read"])
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    ).toEqual(["Attendance", "Students"])
    const attendance = screen.getByRole("region", { name: "Attendance" })
    expect(
      within(attendance).getByRole("link", { name: /Low attendance/ })
    ).toHaveAttribute("href", "/app/attendance/registers?tab=defaulters")
  })

  it("is closed to someone who may read none", () => {
    mockApi(() => undefined)
    renderApp(<ReportsHub />, "", ["notices:read"])
    expect(screen.queryByRole("link")).toBeNull()
  })
})

it("opens a result on the sheet asked for", async () => {
  mockApi(({ path }) =>
    path === "/api/result-definitions"
      ? ok([
          {
            id: "r1",
            name: "Half-yearly",
            academicYearId: "y1",
            classId: "c1",
            className: "Class 6",
            examId: "e1",
            exams: [],
            status: { ready: true, sheets: {}, current: true },
          },
        ])
      : undefined
  )
  renderApp(<Results />, "?session=y1&view=merit")
  expect(
    await screen.findByRole("link", { name: /Half-yearly/ })
  ).toHaveAttribute(
    "href",
    "/app/exams/results?session=y1&result=r1&view=merit"
  )
})

it("exports the due list on screen as Excel", async () => {
  const { writes } = mockApi(({ method, path }) => {
    if (path === "/api/fees/dues" || path.startsWith("/api/fees/reports/")) {
      return ok({
        asOf: "2026-12-30",
        students: [
          {
            studentId: "s1",
            name: "Rafi Ahmed",
            admissionNumber: "S-1",
            className: "Class 6",
            sectionName: "A",
            rollNo: "1",
            outstanding: 5000,
            overdue: 5000,
            oldestDueDate: "2026-12-01",
            buckets: {
              current: 0,
              "0-30": 5000,
              "31-60": 0,
              "61-90": 0,
              "90+": 0,
            },
          },
        ],
      })
    }
    if (path === "/api/reports/exports" && method === "POST") {
      return ok({ id: "j1" })
    }
    return undefined
  })
  renderApp(<FeeReports />, "?minDays=10&class=c1")
  await userEvent.click(
    await screen.findByRole("button", { name: "Export Excel" })
  )
  await waitFor(() =>
    expect(writes()[0]?.body).toEqual({
      report: "fees.defaulters",
      params: { classId: "c1", minDays: 10 },
    })
  )
})
