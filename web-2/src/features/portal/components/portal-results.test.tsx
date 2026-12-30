import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { PortalResults } from "./portal-results"

const nav = vi.hoisted(() => ({ child: "" }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.child),
  usePathname: () => "/student/results",
  useRouter: () => ({ replace: vi.fn() }),
}))

beforeEach(() => {
  nav.child = ""
})
afterEach(() => vi.unstubAllGlobals())

const summary = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  sessionName: "2026",
  className: "Class 6",
  percentage: 71.5,
  gpa: 4.5,
  grade: "A",
  passed: true,
  publishedAt: "2026-07-20T04:00:00.000Z",
  ...extra,
})
const subject = (name: string, extra: object = {}) => ({
  classSubjectId: name,
  subjectName: name,
  subjectCode: null,
  marks: 80,
  fullMarks: 100,
  grade: "A+",
  point: 5,
  passed: true,
  absent: false,
  exempt: false,
  isFourth: false,
  grace: 0,
  parts: "",
  components: [],
  ...extra,
})
const DETAIL = {
  id: "r1",
  name: "Rafi Ahmed",
  total: 143,
  fullMarks: 200,
  percentage: 71.5,
  gpa: 4.5,
  grade: "A",
  passed: true,
  positionSection: null,
  positionClass: null,
  remarks: "Steady progress",
  reportCardAt: "2026-07-21T04:00:00.000Z",
  subjects: [
    subject("Bangla"),
    subject("Physics", {
      marks: 20,
      grade: "F",
      passed: false,
      components: [
        { code: "cq", value: 20, absent: false, exempt: false },
        { code: "viva", value: null, absent: true, exempt: false },
      ],
    }),
  ],
}

function backend({
  list = {
    blocked: false,
    reason: null,
    results: [
      summary("r1", "Half-yearly"),
      summary("r2", "Class test", { gpa: null, passed: false, grade: "F" }),
    ],
  } as object,
  detail = DETAIL as object,
} = {}) {
  return mockApi(({ path }) => {
    if (path === "/api/portal/children") {
      return ok([
        { studentId: "s1", name: "Rafi Ahmed", nameBn: null, enrollment: null },
      ])
    }
    if (path === "/api/portal/children/s1/results") return ok(list)
    if (path === "/api/portal/children/s1/results/r1") return ok(detail)
    if (path.endsWith("/report-card")) return fail(404, "NO_REPORT_CARD")
  })
}

it("lists published results, and opens one with its subjects", async () => {
  backend()
  renderApp(<PortalResults />)
  const list = await screen.findByRole("list", { name: "Published results" })
  const [first, second] = within(list).getAllByRole("listitem")
  expect(first!.textContent).toContain("GPA 4.50")
  expect(first!.textContent).toContain("Class 6 · 2026")
  // No grade points: the percentage stands in.
  expect(second!.textContent).toContain("71.5%")
  expect(second!.textContent).toContain("Fail")

  await userEvent.click(screen.getByRole("button", { name: "Half-yearly" }))
  const table = await screen.findByRole("table", {
    name: "Marks of Rafi Ahmed",
  })
  const physics = within(table).getByRole("row", { name: /Physics/ })
  expect(physics.textContent).toContain("CQ 20 · VIVA Absent")
  expect(physics.textContent).toContain("F (failed)")
  expect(screen.getByText("143 of 200")).toBeTruthy()
  expect(screen.getByText("Steady progress")).toBeTruthy()
  // The school keeps positions off its report cards.
  expect(screen.queryByText("Position in class")).toBeNull()

  await userEvent.click(screen.getByRole("button", { name: "All results" }))
  expect(
    await screen.findByRole("list", { name: "Published results" })
  ).toBeTruthy()
})

it("says why results are held, and where the fees are", async () => {
  nav.child = "child=s1"
  const { calls } = backend({
    list: { blocked: true, reason: "RESULTS_HELD_FOR_DUES", results: [] },
  })
  renderApp(<PortalResults />, "?result=r1")
  expect(await screen.findByText("Results are on hold")).toBeTruthy()
  expect(
    screen.getByRole("link", { name: "See fees" }).getAttribute("href")
  ).toBe("/student/fees?child=s1")
  expect(calls.some((c) => c.path.endsWith("/results/r1"))).toBe(false)
})

it("says when there are none, and when a card isn't made", async () => {
  backend({ list: { blocked: false, reason: null, results: [] } })
  const { unmount } = renderApp(<PortalResults />, "?result=gone")
  expect(await screen.findByText("No results yet")).toBeTruthy()
  unmount()
  backend({ detail: { ...DETAIL, reportCardAt: null, positionClass: 3 } })
  renderApp(<PortalResults />, "?result=r1")
  expect(
    await screen.findByText("The school hasn't made the report card yet.")
  ).toBeTruthy()
  expect(screen.getByText("Position in class")).toBeTruthy()
  expect(
    screen.queryByRole("button", { name: "Download report card" })
  ).toBeNull()
})

it("tells when the report card can't be downloaded", async () => {
  backend()
  renderApp(<PortalResults />, "?result=r1")
  await userEvent.click(
    await screen.findByRole("button", { name: "Download report card" })
  )
  expect(await screen.findByRole("alert")).toBeTruthy()
})
