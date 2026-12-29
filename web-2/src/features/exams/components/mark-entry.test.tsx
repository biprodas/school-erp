import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { MarkEntryDto } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { MarkEntry } from "./mark-entry"

vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() }),
}))

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const PARTS = [
  { id: "cq", component: "cq", fullMarks: 70, passMarks: 23 },
  { id: "mcq", component: "mcq", fullMarks: 30, passMarks: 10 },
]
type Cells = Record<
  string,
  { value: number | null; absent: boolean; exempt: boolean }
>
const student = (n: number, name: string, over: object = {}) => ({
  enrollmentId: `e${n}`,
  studentId: `s${n}`,
  admissionNumber: `26000${n}`,
  name,
  rollNo: String(n),
  isFourth: false,
  active: true,
  sits: true,
  marks: {} as Cells,
  complete: false,
  computed: {
    marks: 0,
    letter: "F",
    passed: false,
    exempt: false,
    failedComponents: [],
  },
  ...over,
})
const gridOf = (over: object = {}, sheet: object = {}) => ({
  sheet: {
    id: "m1",
    status: "draft",
    sectionId: "sec",
    sectionName: "A",
    className: "Class 9",
    examId: "x1",
    examName: "Half-yearly",
    subjectName: "Physics",
    reopenReason: null,
    ...sheet,
  },
  subject: { id: "es", fullMarks: 100, passMarks: 33, components: PARTS },
  gradingSystem: { id: "g", name: "GPA 5.0" },
  students: [student(1, "Nusrat Jahan"), student(2, "Rafi Islam")],
  canEnter: true,
  actions: ["submit"],
  ...over,
})

/** A server that keeps the marks it is sent, like the real one. */
function sheetApi(grid = gridOf(), refuse?: () => Response | undefined) {
  let now = grid
  return mockApi(({ method, path, body }) => {
    if (path !== "/api/mark-sheets/m1/marks") return undefined
    if (method === "PUT") {
      const refused = refuse?.()
      if (refused) return refused
      const { entries } = body as { entries: MarkEntryDto[] }
      now = {
        ...now,
        students: now.students.map((s) => {
          const marks = { ...s.marks }
          for (const e of entries) {
            if (e.enrollmentId !== s.enrollmentId) continue
            marks[e.componentId] = {
              value: e.value ?? null,
              absent: !!e.absent,
              exempt: !!e.exempt,
            }
          }
          const complete = PARTS.every(
            (p) =>
              marks[p.id] && (marks[p.id].value !== null || marks[p.id].absent)
          )
          const total = PARTS.reduce((n, p) => n + (marks[p.id]?.value ?? 0), 0)
          return {
            ...s,
            marks,
            complete,
            computed: {
              ...s.computed,
              marks: total,
              letter: total >= 80 ? "A+" : "F",
              passed: total >= 80,
            },
          }
        }),
      }
    }
    return ok(now)
  })
}
const cell = (name: string, part: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name: `${name}, ${part}` })
const open = async () => {
  renderApp(<MarkEntry />, "?exam=x1&sheet=m1")
  await screen.findByRole("textbox", { name: "Nusrat Jahan, CQ" })
}

describe("mark grid", () => {
  it("fills a sheet by keyboard, saves by itself and shows the grade", async () => {
    const api = sheetApi()
    await open()
    await userEvent.click(cell("Nusrat Jahan", "CQ"))
    // Down the CQ column; past its end is the top of MCQ.
    await userEvent.keyboard("60{Enter}50{Enter}25{Enter}ab{ArrowUp}")
    expect(document.activeElement).toBe(cell("Nusrat Jahan", "MCQ"))
    // The whole mark is selected, so an arrow leaves the cell.
    await userEvent.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(cell("Nusrat Jahan", "CQ"))
    expect(await screen.findByText("All marks saved")).toBeTruthy()

    const sent = api
      .writes()
      .flatMap((w) => (w.body as { entries: [] }).entries)
    expect(sent).toHaveLength(4)
    expect(sent).toContainEqual({
      enrollmentId: "e2",
      componentId: "mcq",
      value: null,
      absent: true,
      exempt: false,
    })
    expect(api.writes()[0].headers.get("Idempotency-Key")).toBeTruthy()
    expect(cell("Rafi Islam", "MCQ").value).toBe("AB")
    const row = screen.getByRole("row", { name: /Nusrat Jahan/ })
    expect(within(row).getByText("A+")).toBeTruthy()
    expect(screen.getByText("2 of 2 students complete")).toBeTruthy()
  })

  it("holds back a mark over full marks; Escape puts the saved one back", async () => {
    const api = sheetApi()
    await open()
    await userEvent.type(cell("Nusrat Jahan", "MCQ"), "31")
    expect(screen.getByText("At most 30")).toBeTruthy()
    expect(cell("Nusrat Jahan", "MCQ").getAttribute("aria-invalid")).toBe(
      "true"
    )
    expect(
      await screen.findByText("1 mark needs fixing", undefined, {
        timeout: 3000,
      })
    ).toBeTruthy()
    // "3" may have been sent on the way; 31 never is.
    expect(JSON.stringify(api.writes())).not.toContain("31")
    await userEvent.keyboard("{Escape}")
    expect(screen.queryByText("At most 30")).toBeNull()
  })

  it("pastes a block from a spreadsheet and marks a student absent", async () => {
    const api = sheetApi()
    await open()
    await userEvent.click(cell("Nusrat Jahan", "CQ"))
    await userEvent.paste("61\t26\n52\t\n99\t9")
    expect(cell("Nusrat Jahan", "MCQ").value).toBe("26")
    expect(cell("Rafi Islam", "CQ").value).toBe("52")
    expect(cell("Rafi Islam", "MCQ").value).toBe("")
    await waitFor(() => expect(api.writes()).toHaveLength(1))

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Rafi Islam" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Absent" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(2))
    expect(cell("Rafi Islam", "CQ").value).toBe("AB")
    expect(cell("Rafi Islam", "MCQ").value).toBe("AB")
  })

  it("keeps marks when a save fails, and saves them on retry", async () => {
    let down = true
    const api = sheetApi(gridOf(), () =>
      down ? fail(503, "UNAVAILABLE") : undefined
    )
    await open()
    await userEvent.type(cell("Nusrat Jahan", "CQ"), "60")
    await screen.findByText(/Not saved. Trying again/)
    expect(cell("Nusrat Jahan", "CQ").value).toBe("60")
    down = false
    await userEvent.click(screen.getByRole("button", { name: "Save now" }))
    expect(await screen.findByText("All marks saved")).toBeTruthy()
    expect(api.writes()).toHaveLength(2)
  })

  it("stops when the sheet was submitted meanwhile", async () => {
    const api = sheetApi(gridOf(), () => fail(409, "MARK_SHEET_LOCKED"))
    await open()
    await userEvent.type(cell("Nusrat Jahan", "CQ"), "60")
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toContain("was submitted while you were typing")
    const before = api.writes().length
    await userEvent.click(within(alert).getByRole("button"))
    await waitFor(() => expect(cell("Nusrat Jahan", "CQ").value).toBe(""))
    expect(api.writes()).toHaveLength(before)
  })

  it("is read-only once submitted, for others' subjects, and for old marks", async () => {
    sheetApi(gridOf({}, { status: "submitted" }))
    const first = renderApp(<MarkEntry />, "?sheet=m1")
    await screen.findByText(/have been submitted/)
    expect(screen.queryByRole("textbox")).toBeNull()
    first.unmount()

    sheetApi(gridOf({ canEnter: false }))
    const second = renderApp(<MarkEntry />, "?sheet=m1")
    await screen.findByText("Only the subject's teacher enters these marks.")
    expect(screen.queryByRole("textbox")).toBeNull()
    second.unmount()

    sheetApi(
      gridOf({
        students: [
          student(1, "Nusrat Jahan", { sits: false, active: false }),
          student(2, "Rafi Islam"),
        ],
      })
    )
    renderApp(<MarkEntry />, "?sheet=m1")
    await screen.findByText("Left the section")
    expect(screen.getAllByRole("textbox")).toHaveLength(2)
  })
})

describe("submitting a sheet", () => {
  const filled = (value: number | null) => ({
    cq: { value: 60, absent: false, exempt: false },
    mcq: { value, absent: false, exempt: false },
  })

  it("goes to the first missing mark; a student who left isn't missing", async () => {
    const api = sheetApi(
      gridOf({
        students: [
          student(1, "Nusrat Jahan", { sits: false, active: false }),
          student(2, "Rafi Islam", { marks: filled(null) }),
        ],
      })
    )
    renderApp(<MarkEntry />, "?sheet=m1")
    expect(await screen.findByText("0 of 1 students complete")).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Submit marks" }))
    expect(screen.getByRole("alert").textContent).toBe(
      "1 student still needs marks, absent or exempt."
    )
    expect(document.activeElement).toBe(cell("Rafi Islam", "MCQ"))
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(api.writes()).toHaveLength(0)
  })

  it("submits once complete and saved", async () => {
    let status = "draft"
    const api = mockApi(({ method, path }) => {
      if (path === "/api/mark-sheets/m1/submit" && method === "POST") {
        status = "submitted"
        return ok({})
      }
      if (path !== "/api/mark-sheets/m1/marks") return undefined
      return ok(
        gridOf(
          {
            students: [
              student(1, "Nusrat Jahan", {
                marks: filled(25),
                complete: true,
              }),
            ],
            actions: status === "draft" ? ["submit"] : [],
          },
          { status, submittedAt: "2026-12-29T06:00:00Z" }
        )
      )
    })
    await open()
    // Typing holds the button back until it is saved.
    await userEvent.type(cell("Nusrat Jahan", "MCQ"), "1")
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Submit marks" })
        .disabled
    ).toBe(true)
    await screen.findByText("All marks saved")
    await userEvent.click(screen.getByRole("button", { name: "Submit marks" }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Submit marks" })
    )
    expect(await screen.findByText(/have been submitted/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Submit marks" })).toBeNull()
    expect(api.writes().at(-1)?.path).toBe("/api/mark-sheets/m1/submit")
  })

  it("reopens only with a reason", async () => {
    const api = sheetApi(
      gridOf({ actions: ["approve", "reopen"] }, { status: "submitted" })
    )
    renderApp(<MarkEntry />, "?sheet=m1")
    await userEvent.click(await screen.findByRole("button", { name: "Reopen" }))
    const dialog = await screen.findByRole("alertdialog")
    const confirm = within(dialog).getByRole<HTMLButtonElement>("button", {
      name: "Reopen",
    })
    expect(confirm.disabled).toBe(true)
    await userEvent.type(
      within(dialog).getByLabelText("Why is it reopened?"),
      "MCQ re-check"
    )
    await userEvent.click(confirm)
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/mark-sheets/m1/reopen",
      body: { reason: "MCQ re-check" },
    })
  })

  it("says so when someone else moved the sheet on", async () => {
    mockApi(({ path }) => {
      if (path === "/api/mark-sheets/approve") {
        return fail(409, "MARK_SHEET_WRONG_STATUS")
      }
      if (path !== "/api/mark-sheets/m1/marks") return undefined
      return ok(gridOf({ actions: ["approve"] }, { status: "submitted" }))
    })
    renderApp(<MarkEntry />, "?sheet=m1")
    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" })
    )
    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "Someone else has changed this"
    )
  })
})

describe("the board", () => {
  const sheet = (id: string, subjectName: string, over: object = {}) => ({
    id,
    subjectName,
    canEnter: false,
    sectionId: "sec",
    sectionName: "A",
    className: "Class 9",
    status: "draft",
    started: false,
    reopenReason: null,
    actions: [],
    ...over,
  })
  const boardApi = (sheets: object[], permissions?: string[]) =>
    mockApi(({ path }) => {
      if (path === "/api/exams") {
        return page([{ id: "x1", name: "Half-yearly" }])
      }
      if (path === "/api/exams/x1/mark-sheets") return ok(sheets)
      if (path === "/api/auth/me" && permissions) {
        return ok({ isAdmin: false, permissions, plan: { modules: [] } })
      }
      return undefined
    })

  it("lists a teacher's own subjects of an open exam by section", async () => {
    const keys = ["results:read", "results:enter"]
    const api = boardApi(
      [sheet("m1", "Physics", { canEnter: true }), sheet("m2", "Bangla")],
      keys
    )
    renderApp(<MarkEntry />, "", keys)
    const link = await screen.findByRole("link", { name: /Physics/ })
    expect(link.getAttribute("href")).toBe("/app/exams/marks?exam=x1&sheet=m1")
    expect(link.textContent).toContain("Not started")
    expect(screen.getByRole("heading", { name: "Class 9 – A" })).toBeTruthy()
    expect(screen.queryByText("Bangla")).toBeNull()
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(
      api.calls.find((c) => c.path === "/api/exams")?.query.get("status")
    ).toBe("open")
  })

  it("shows a principal every sheet, and approves the ready ones", async () => {
    const keys = ["results:read", "results:approve"]
    const ready = { status: "submitted", started: true, actions: ["approve"] }
    const api = boardApi(
      [
        sheet("m1", "Physics", ready),
        sheet("m2", "Bangla", ready),
        sheet("m3", "Maths", { started: true, reopenReason: "Wrong script" }),
        sheet("m4", "Biology", { status: "published", started: true }),
      ],
      keys
    )
    renderApp(<MarkEntry />, "", keys)
    expect(await screen.findByText("1 of 4 mark sheets approved")).toBeTruthy()
    expect(screen.getByText("Reopened: Wrong script")).toBeTruthy()

    await userEvent.click(
      screen.getByRole("checkbox", { name: /Select all 2 sheets/ })
    )
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Select Bangla, Class 9 – A" })
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Approve 1 sheet" })
    )
    const dialog = await screen.findByRole("alertdialog", {
      name: "Approve 1 mark sheet?",
    })
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/mark-sheets/approve",
      body: { markSheetIds: ["m1"] },
    })

    await userEvent.click(
      await screen.findByRole("button", { name: "In progress 1" })
    )
    expect(screen.getByRole("link", { name: /Maths/ })).toBeTruthy()
    expect(screen.queryByRole("link", { name: /Physics/ })).toBeNull()
  })
})
