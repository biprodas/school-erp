import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { resetTrackedJobs } from "~/features/jobs/jobs"
import { fail, mockApi, ok, renderApp, type ApiCall } from "~/test/api"

import { ReportCards } from "./report-cards"
import { StudentReportCard } from "./student-report-card"

afterEach(() => {
  resetTrackedJobs()
  vi.unstubAllGlobals()
})

const definition = (over: object = {}, status: object = {}) => ({
  id: "d1",
  academicYearId: "y1",
  classId: "c9",
  schoolClass: { id: "c9", name: "Class 9", level: 9 },
  name: "Half-yearly",
  examId: "x1",
  computedAt: "2026-06-20T06:00:00.000Z",
  exams: [],
  status: { allApproved: true, current: true, published: true, ...status },
  actions: [],
  ...over,
})
const section = (name: string, over: object = {}) => ({
  sectionId: name,
  sectionName: name,
  students: 30,
  made: 0,
  outdated: 0,
  withoutRemarks: 0,
  lastMadeAt: null,
  ...over,
})

function cardsApi(
  definitions = [definition()],
  sections = [section("A"), section("B")],
  answer?: (call: ApiCall) => Response | undefined,
  modules = ["report_cards"]
) {
  return mockApi((call) => {
    const own = answer?.(call)
    if (own) return own
    const { method, path } = call
    if (path === "/api/auth/me") {
      return ok({ isAdmin: true, permissions: [], plan: { modules } })
    }
    if (path === "/api/academic-years/current") {
      return ok({ id: "y1", name: "2026" })
    }
    if (path === "/api/result-definitions") return ok(definitions)
    if (path === "/api/result-definitions/d1/report-cards") {
      return method === "GET"
        ? ok({ language: "bn", sections })
        : ok({ id: "j1", status: "queued" })
    }
    if (path === "/api/jobs/j1") {
      return ok({
        id: "j1",
        status: "succeeded",
        progress: 100,
        downloadUrl: "https://files.test/cards.pdf",
      })
    }
    return undefined
  })
}

describe("ReportCards", () => {
  it("offers only results that are worked out", async () => {
    cardsApi([
      definition(),
      definition({ id: "d2", name: "Annual", computedAt: null }),
    ])
    const user = userEvent.setup()
    renderApp(<ReportCards />)
    const choice = await screen.findByLabelText("Result")
    expect(within(choice).queryByText("Annual")).toBeNull()
    await user.selectOptions(choice, "Half-yearly")
    expect(await screen.findByText("Section A")).toBeVisible()
  })

  it("makes a section's cards in the chosen language, then offers the file", async () => {
    const api = cardsApi()
    const user = userEvent.setup()
    renderApp(<ReportCards />, "?result=d1")
    // The school's own language comes first.
    const language = await screen.findByLabelText("Language of the cards")
    expect(language).toHaveValue("bn")
    await user.selectOptions(language, "English")
    await user.click(
      screen.getByRole("button", { name: "Make cards for section A" })
    )
    expect(
      await screen.findByRole("button", { name: "Download" })
    ).toBeVisible()
    expect(api.writes()).toMatchObject([
      {
        path: "/api/result-definitions/d1/report-cards",
        body: { sectionId: "A", language: "en" },
      },
    ])
    // How many are made is read again.
    await waitFor(() =>
      expect(
        api.calls.filter(
          (c) => c.method === "GET" && c.path.endsWith("/report-cards")
        ).length
      ).toBeGreaterThan(1)
    )
  })

  it("says what is made, outdated and missing remarks", async () => {
    cardsApi(undefined, [
      section("A", {
        made: 30,
        outdated: 2,
        lastMadeAt: "2026-06-21T06:00:00.000Z",
      }),
      section("B", { made: 28, withoutRemarks: 1 }),
    ])
    renderApp(<ReportCards />, "?result=d1")
    const [a, b] = within(
      await screen.findByRole("list", { name: "Sections" })
    ).getAllByRole("listitem")
    expect(a).toHaveTextContent("30 students · All cards made 21 Jun 2026")
    expect(a).toHaveTextContent("Remarks changed on 2 cards since.")
    expect(b).toHaveTextContent("28 of 30 cards made")
    expect(b).toHaveTextContent("1 student has no remarks yet.")
    expect(
      within(a).getByRole("button", { name: "Make again, section A" })
    ).toBeEnabled()
  })

  it("makes none while the results are out of date", async () => {
    cardsApi([definition({}, { current: false })])
    renderApp(<ReportCards />, "?result=d1")
    expect(
      await screen.findByText(/once the results are worked out again/)
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Make cards for section A" })
    ).toHaveAttribute("aria-disabled", "true")
  })

  it("shows the results again when they changed in the meantime", async () => {
    const api = cardsApi(undefined, undefined, ({ method }) =>
      method === "POST" ? fail(409, "RESULTS_NOT_CURRENT") : undefined
    )
    const user = userEvent.setup()
    renderApp(<ReportCards />, "?result=d1")
    await user.click(
      await screen.findByRole("button", { name: "Make cards for section A" })
    )
    await waitFor(() =>
      expect(
        api.calls.filter((c) => c.path === "/api/result-definitions").length
      ).toBeGreaterThan(1)
    )
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull()
  })

  it("is closed to schools whose plan lacks it, and without the permission", async () => {
    const api = cardsApi(undefined, undefined, undefined, [])
    const { unmount } = renderApp(<ReportCards />)
    expect(await screen.findByText("Not in your school's plan")).toBeVisible()
    unmount()
    renderApp(<ReportCards />, "", ["results:read"])
    expect(screen.queryByLabelText("Result")).toBeNull()
    expect(api.calls.some((c) => c.path.includes("result-definitions"))).toBe(
      false
    )
  })
})

describe("StudentReportCard", () => {
  const result = (over: object) =>
    ({
      id: "r1",
      reportCardAt: null,
      reportCardOutdated: false,
      ...over,
    }) as Parameters<typeof StudentReportCard>[0]["result"]

  it("downloads the card, and links to making an outdated one again", async () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign })
    cardsApi(undefined, undefined, ({ path }) =>
      path === "/api/results/r1/report-card"
        ? ok({ url: "https://files.test/card.pdf" })
        : undefined
    )
    const user = userEvent.setup()
    renderApp(
      <StudentReportCard
        cardsHref="/app/exams/report-cards?result=d1"
        result={result({
          reportCardAt: "2026-06-21T06:00:00.000Z",
          reportCardOutdated: true,
        })}
      />
    )
    expect(screen.getByText(/remarks changed after/)).toBeVisible()
    expect(
      await screen.findByRole("link", { name: "Make report cards" })
    ).toHaveAttribute("href", "/app/exams/report-cards?result=d1")
    await user.click(
      screen.getByRole("button", { name: "Download report card" })
    )
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("https://files.test/card.pdf")
    )
  })

  it("shows nothing to someone who can't make a missing card", () => {
    cardsApi()
    renderApp(<StudentReportCard cardsHref="/x" result={result({})} />, "", [
      "results:read",
    ])
    expect(screen.queryByText("Report card")).toBeNull()
  })
})
