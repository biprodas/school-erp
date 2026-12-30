import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { PortalAttendance } from "./portal-attendance"

const nav = vi.hoisted(() => ({ child: "" }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.child),
  usePathname: () => "/student/attendance",
  useRouter: () => ({ replace: vi.fn() }),
}))

beforeEach(() => {
  nav.child = ""
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-15T06:00:00Z") })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const CHILDREN = [
  {
    studentId: "s1",
    name: "Rafi Ahmed",
    nameBn: null,
    enrollment: { id: "e1" },
  },
  { studentId: "s2", name: "Nusrat Ahmed", nameBn: null, enrollment: null },
]
const TALLY = {
  days: 0,
  present: 0,
  absent: 0,
  late: 0,
  leave: 0,
  halfDay: 0,
  percentage: null as number | null,
}
const SESSION = {
  ...TALLY,
  from: "2026-09-01",
  to: "2026-10-15",
  days: 30,
  present: 27,
  absent: 3,
  percentage: 90,
}
const day = (
  date: string,
  status: string,
  label: string,
  countsAs: string
) => ({
  date,
  status,
  label,
  labelBn: label,
  countsAs,
})
const OCTOBER = {
  from: "2026-10-01",
  to: "2026-10-31",
  tally: {
    ...TALLY,
    days: 3,
    present: 1,
    absent: 1,
    leave: 1,
    percentage: 33.3,
  },
  days: [
    day("2026-10-01", "present", "Present", "present"),
    day("2026-10-04", "absent", "Absent", "absent"),
    day("2026-10-05", "medical", "Medical leave", "leave"),
  ],
  holidays: [
    {
      name: "Durga Puja",
      nameBn: null,
      dateFrom: "2026-10-20",
      dateTo: "2026-10-21",
    },
  ],
  session: SESSION,
}
const SEPTEMBER = {
  ...OCTOBER,
  from: "2026-09-01",
  to: "2026-09-30",
  tally: TALLY,
  days: [],
  holidays: [],
}

const backend = (attendance?: () => Response) =>
  mockApi(({ path, query }) => {
    if (path === "/api/settings/display") {
      return ok({
        locale: {
          timeZone: "Asia/Dhaka",
          dateFormat: "DD/MM/YYYY",
          weekStart: "saturday",
          weekendDays: ["friday"],
        },
      })
    }
    if (path === "/api/portal/children") return ok(CHILDREN)
    if (path === "/api/portal/children/s1/attendance") {
      if (attendance) return attendance()
      return ok(query.get("month") === "2026-10" ? OCTOBER : SEPTEMBER)
    }
  })

const cell = (name: RegExp) => screen.findByRole("cell", { name })

it("shows this month as a calendar, its percentage and the days to note", async () => {
  backend()
  renderApp(<PortalAttendance />)
  expect(await cell(/^4\s*Absent$/)).toBeTruthy()
  expect(await cell(/^5\s*Medical leave$/)).toBeTruthy()
  expect(await cell(/^20\s*Durga Puja$/)).toBeTruthy()
  expect(await cell(/^16\s*Weekend$/)).toBeTruthy()
  expect((await cell(/^15$/)).getAttribute("aria-current")).toBe("date")
  expect(screen.getAllByRole("columnheader")[0]!.textContent).toContain(
    "Saturday"
  )
  expect(screen.getByText("33.3%")).toBeTruthy()
  expect(screen.getByText("90%")).toBeTruthy()
  expect(screen.getByText("Present 27 of 30 days")).toBeTruthy()
  const notable = screen
    .getByRole("heading", { name: "Absences, late days and leave" })
    .closest("div")!
  expect(within(notable).getAllByRole("listitem")).toHaveLength(2)
})

it("goes back to the session's first month, and no further than today", async () => {
  const { calls } = backend()
  renderApp(<PortalAttendance />)
  const back = await screen.findByRole("button", { name: "Previous month" })
  const next = screen.getByRole("button", { name: "Next month" })
  expect(next).toHaveProperty("disabled", true)
  await userEvent.click(back)
  expect(
    await screen.findByText("No attendance has been taken this month.")
  ).toBeTruthy()
  expect(screen.getByRole("heading", { name: "September 2026" })).toBeTruthy()
  expect(back).toHaveProperty("disabled", true)
  await userEvent.click(next)
  expect(await cell(/Absent/)).toBeTruthy()
  expect(
    calls
      .filter((c) => c.path.endsWith("/attendance"))
      .map((c) => c.query.get("month"))
  ).toContain("2026-09")
})

it("reads a mistyped or future month as this month", async () => {
  backend()
  renderApp(<PortalAttendance />, "?month=2027-01")
  expect(
    await screen.findByRole("heading", { name: "October 2026" })
  ).toBeTruthy()
})

it("says when the child has no class, and asks nothing", async () => {
  nav.child = "child=s2"
  const { calls } = backend()
  renderApp(<PortalAttendance />)
  expect(await screen.findByText("Not in a class this session")).toBeTruthy()
  expect(calls.some((c) => c.path.endsWith("/attendance"))).toBe(false)
})

it("offers a retry when loading fails", async () => {
  let broken = true
  backend(() => (broken ? fail(400, "X") : ok(OCTOBER)))
  renderApp(<PortalAttendance />)
  const retry = await screen.findByRole("button", { name: /try again|retry/i })
  broken = false
  await userEvent.click(retry)
  await waitFor(() => expect(screen.getByRole("table")).toBeTruthy())
})
