import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp, type ApiCall } from "~/test/api"

import { Results } from "./results"

vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() }),
}))

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const definition = (over: object = {}, status: object = {}) => ({
  id: "d1",
  academicYearId: "y1",
  academicYear: { id: "y1", name: "2026" },
  classId: "c9",
  schoolClass: { id: "c9", name: "Class 9", level: 9 },
  name: "Half-yearly",
  examId: "x1",
  computedAt: "2026-06-20T06:00:00.000Z",
  publishedAt: null,
  exams: [
    {
      examId: "x1",
      name: "Half-yearly",
      status: "open",
      weight: 100,
      sheets: 4,
      approved: 4,
    },
  ],
  status: {
    sheets: 4,
    approved: 4,
    allApproved: true,
    current: true,
    published: false,
    ...status,
  },
  actions: ["tabulate", "publish"],
  ...over,
})
const subject = (name: string, marks: number, over: object = {}) => ({
  classSubjectId: name,
  subjectName: name,
  subjectCode: null,
  marks,
  fullMarks: 100,
  grade: marks >= 80 ? "A+" : "F",
  point: marks >= 80 ? 5 : 0,
  passed: marks >= 33,
  absent: false,
  exempt: false,
  isFourth: false,
  grace: 0,
  parts: "",
  components: [],
  ...over,
})
const result = (id: string, name: string, over: object = {}) => ({
  id,
  enrollmentId: `e-${id}`,
  studentId: `s-${id}`,
  admissionNumber: `26-${id}`,
  name,
  nameBn: null,
  rollNo: id.slice(1),
  sectionId: "A",
  sectionName: "A",
  total: 170,
  fullMarks: 200,
  percentage: 85,
  gpa: 5,
  grade: "A+",
  passed: true,
  failedCount: 0,
  graceUsed: 0,
  positionSection: 1,
  positionClass: 1,
  remarks: null as string | null,
  publishedAt: null,
  subjects: [subject("Bangla", 85), subject("Physics", 85)],
  canRemark: true,
  ...over,
})
const ROWS = [
  result("r1", "Nusrat Jahan"),
  result("r2", "Rafi Islam", {
    sectionId: "B",
    sectionName: "B",
    positionClass: 2,
    positionSection: 1,
  }),
  result("r3", "Sumi Akter", {
    positionClass: 3,
    positionSection: 2,
    passed: false,
    grade: "F",
    gpa: 0,
    subjects: [
      subject("Bangla", 85),
      subject("Physics", 20, {
        components: [
          { code: "cq", value: 12, fullMarks: 70, absent: false },
          { code: "mcq", value: 8, fullMarks: 30, absent: false },
        ],
      }),
    ],
  }),
]

function resultApi(
  view = definition(),
  answer?: (call: ApiCall) => Response | undefined
) {
  return mockApi((call) => {
    const own = answer?.(call)
    if (own) return own
    const { method, path, body } = call
    if (path === "/api/academic-years/current") {
      return ok({ id: "y1", name: "2026" })
    }
    if (path === "/api/result-definitions" && method === "GET") {
      return ok([view])
    }
    if (path === "/api/result-definitions/d1") return ok(view)
    if (path === "/api/result-definitions/d1/results") return ok(ROWS)
    if (path === "/api/result-definitions/d1/failed") {
      return ok([{ ...ROWS[2], failedSubjects: ["Physics"] }])
    }
    if (method === "PUT" && path.endsWith("/remarks")) {
      const id = path.split("/")[3]
      return ok({ ...ROWS.find((r) => r.id === id), ...(body as object) })
    }
    return undefined
  })
}

const names = (table: HTMLElement) =>
  within(table)
    .getAllByRole("button")
    .map((b) => b.textContent)

describe("Results", () => {
  it("lists a session's results by class with what each waits for", async () => {
    resultApi(definition(), ({ path, method }) =>
      path === "/api/result-definitions" && method === "GET"
        ? ok([
            definition(
              {
                id: "d2",
                examId: null,
                name: "Session result",
                exams: [
                  { examId: "x1", name: "Half-yearly", weight: 30, sheets: 4 },
                  { examId: "x2", name: "Annual", weight: 70, sheets: 0 },
                ],
              },
              { allApproved: false, current: false }
            ),
            definition({ id: "d1" }),
          ])
        : undefined
    )
    renderApp(<Results />)
    const list = await screen.findByRole("region", { name: "Class 9" })
    const [own, combined] = within(list).getAllByRole("link")
    // The exam's own result comes before the combined one.
    expect(own).toHaveTextContent("Half-yearlyReady to publish")
    expect(own).toHaveAttribute(
      "href",
      "/app/exams/results?session=y1&result=d1"
    )
    expect(combined).toHaveTextContent(
      "Half-yearly 30% + Annual 70% · Annual isn't open for marks yet"
    )
    expect(combined).toHaveTextContent("Waiting for marks")
  })

  it("shows the sheets, by class or section position", async () => {
    resultApi()
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    const sheet = await screen.findByRole("table", { name: "Tabulation sheet" })
    expect(names(sheet)).toEqual([
      "Nusrat JahanRoll 1",
      "Rafi IslamRoll 2",
      "Sumi AkterRoll 3",
    ])
    const failed = within(sheet).getByRole("row", { name: /Sumi/ })
    expect(failed).toHaveTextContent("20F (failed)")
    expect(failed).toHaveTextContent("0.00")
    expect(screen.getByText("Pass rate").nextSibling).toHaveTextContent("66.7%")

    await user.selectOptions(screen.getByLabelText("Section"), "A")
    expect(names(sheet)).toHaveLength(2)
    expect(within(sheet).getByRole("row", { name: /Sumi/ })).toHaveTextContent(
      /Roll 32/
    )
    await user.click(screen.getByRole("tab", { name: "Failed list" }))
    const list = await screen.findByRole("table", { name: "Failed list" })
    expect(within(list).getAllByRole("row")).toHaveLength(2)
    expect(list).toHaveTextContent("Physics")
  })

  it("publishes after asking", async () => {
    const api = resultApi()
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    await screen.findByRole("table")
    await user.click(screen.getByRole("button", { name: "Publish" }))
    const dialog = screen.getByRole("alertdialog", {
      name: "Publish Half-yearly for Class 9?",
    })
    expect(dialog).toHaveTextContent("3 students have results.")
    expect(api.writes()).toHaveLength(0)
    await user.click(within(dialog).getByRole("button", { name: "Publish" }))
    await waitFor(() =>
      expect(api.writes().map((c) => c.path)).toEqual([
        "/api/result-definitions/d1/publish",
      ])
    )
  })

  it("says so when marks were reopened just before publishing", async () => {
    resultApi(definition(), ({ method, path }) =>
      method === "POST" && path.endsWith("/publish")
        ? fail(409, "RESULTS_NOT_CURRENT")
        : undefined
    )
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    await user.click(await screen.findByRole("button", { name: "Publish" }))
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Publish",
      })
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something changed in the meantime."
    )
  })

  it("follows the job that works results out, and says when it fails", async () => {
    const view = definition(
      { computedAt: null, actions: ["tabulate"] },
      { current: false }
    )
    const api = resultApi(view, ({ method, path }) => {
      if (method === "POST" && path.endsWith("/tabulate")) {
        return ok({ id: "j1", status: "queued" })
      }
      if (path === "/api/jobs/j1") return ok({ id: "j1", status: "failed" })
      return undefined
    })
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    await user.click(
      await screen.findByRole("button", { name: "Work out results" })
    )
    expect(
      await screen.findByText("Working out results: failed. Try again.")
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Work out results" })
    ).toBeEnabled()
    // Nothing is worked out yet, so no rows were asked for.
    expect(api.calls.some((c) => c.path.endsWith("/results"))).toBe(false)
  })

  it("says when unpublished results are out of date", async () => {
    resultApi(
      definition({ actions: [] }, { allApproved: false, current: false })
    )
    renderApp(<Results />, "?result=d1")
    expect(
      await screen.findByText(/the results below are out of date/)
    ).toBeVisible()
  })

  it("warns that working out again hides published results", async () => {
    resultApi(
      definition(
        { actions: ["tabulate"], publishedAt: "2026-06-21T06:00:00.000Z" },
        { published: true }
      )
    )
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    await user.click(
      await screen.findByRole("button", { name: "Work out again" })
    )
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "Families stop seeing these results until you publish them again."
    )
  })

  it("writes remarks one student after another", async () => {
    const api = resultApi()
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1")
    const sheet = await screen.findByRole("table")
    await user.click(within(sheet).getByRole("button", { name: /Nusrat/ }))
    await user.type(
      await screen.findByLabelText("Class teacher's remarks"),
      "Excellent"
    )
    await user.click(screen.getByRole("button", { name: "Save and next" }))
    expect(
      await screen.findByRole("dialog", { name: "Rafi Islam" })
    ).toBeVisible()
    expect(api.writes()).toMatchObject([
      { path: "/api/results/r1/remarks", body: { remarks: "Excellent" } },
    ])
    // An empty box: Rafi's own, not what was typed for Nusrat.
    const box = screen.getByLabelText("Class teacher's remarks")
    expect(box).toHaveValue("")

    // Moving on with something typed asks first.
    await user.type(box, "Good")
    await user.click(screen.getByRole("button", { name: "Next student" }))
    await user.click(await screen.findByRole("button", { name: "Discard" }))
    const last = await screen.findByRole("dialog", { name: "Sumi Akter" })
    expect(last).toHaveTextContent("CQ 12 · MCQ 8")
    expect(
      screen.getByRole("button", { name: "Next student" })
    ).toHaveAttribute("aria-disabled", "true")
    expect(api.writes()).toHaveLength(1)

    await user.click(screen.getByRole("button", { name: "Previous student" }))
    await user.click(screen.getByRole("button", { name: "Previous student" }))
    expect(await screen.findByLabelText("Class teacher's remarks")).toHaveValue(
      "Excellent"
    )
  })

  it("combines at least two of a class's exams by their share", async () => {
    const api = resultApi(definition(), ({ path, query, method }) => {
      if (path === "/api/classes") return page([{ id: "c9", name: "Class 9" }])
      if (path === "/api/exams" && method === "GET") {
        return query.get("classId") === "c9"
          ? page([
              { id: "x1", name: "Half-yearly", weight: 30 },
              { id: "x2", name: "Annual", weight: 70 },
            ])
          : page([])
      }
      return undefined
    })
    const user = userEvent.setup()
    renderApp(<Results />)
    await user.click(
      await screen.findByRole("button", { name: "Combine exams" })
    )
    const form = await screen.findByRole("dialog", { name: "Combine exams" })
    await user.click(within(form).getByRole("combobox", { name: "Class" }))
    await user.click(await screen.findByRole("option", { name: "Class 9" }))
    await user.type(within(form).getByLabelText("Name"), "Session result")
    await user.click(
      await within(form).findByRole("checkbox", { name: "Half-yearly" })
    )
    await user.click(within(form).getByRole("button", { name: "Create" }))
    expect(form).toHaveTextContent("Choose at least two exams.")
    await user.click(within(form).getByRole("checkbox", { name: "Annual" }))
    expect(form).toHaveTextContent("Total 100%")
    const share = within(form).getByLabelText("Share of Annual, percent")
    await user.clear(share)
    await user.type(share, "0")
    expect(form).toHaveTextContent("Each share is a number above 0")
    await user.clear(share)
    await user.type(share, "60")
    expect(form).toHaveTextContent("Total 90%.")
    await user.click(within(form).getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(api.writes()).toMatchObject([
        {
          path: "/api/result-definitions",
          body: {
            academicYearId: "y1",
            classId: "c9",
            name: "Session result",
            items: [
              { examId: "x1", weight: 30 },
              { examId: "x2", weight: 60 },
            ],
          },
        },
      ])
    )
  })

  it("offers a subject teacher no actions and no remarks to write", async () => {
    resultApi(definition({ actions: [] }), ({ path }) =>
      path === "/api/result-definitions/d1/results"
        ? ok([{ ...ROWS[0], canRemark: false, remarks: "Well done" }])
        : undefined
    )
    const user = userEvent.setup()
    renderApp(<Results />, "?result=d1", ["results:read"])
    await user.click(await screen.findByRole("button", { name: /Nusrat/ }))
    expect(await screen.findByText("Well done")).toBeVisible()
    expect(screen.queryByRole("textbox")).toBeNull()
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull()
  })
})
