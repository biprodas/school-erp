import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { ExamDetail } from "./exam-detail"
import { ExamsList } from "./exams-list"

const push = vi.fn()
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push }),
  usePathname: () => "/app/exams/e1",
}))

beforeEach(() => {
  resetUnsavedChanges()
  push.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

const YEAR = {
  id: "y1",
  name: "2026",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  isCurrent: true,
}
const exam = (over: object = {}) => ({
  id: "e1",
  name: "Half-yearly exam",
  academicYearId: "y1",
  academicYear: YEAR,
  examTypeId: null,
  examType: null,
  termId: null,
  term: null,
  weight: 30,
  startDate: "2026-06-01",
  endDate: "2026-06-12",
  status: "draft",
  ...over,
})
const subject = (id: string, name: string, over: object = {}) => ({
  id,
  examId: "e1",
  classId: "c9",
  classSubjectId: `cs-${id}`,
  classSubject: { subjectType: "compulsory", subject: { name } },
  fullMarks: 100,
  passMarks: 33,
  hasMarks: false,
  components: [
    { id: `${id}-cq`, component: "cq", fullMarks: 70, passMarks: 23 },
    { id: `${id}-mcq`, component: "mcq", fullMarks: 30, passMarks: 10 },
  ],
  ...over,
})
const CLASSES = [
  { id: "c9", name: "Class 9" },
  { id: "c10", name: "Class 10" },
]

describe("ExamsList", () => {
  const lists = (path: string) => {
    if (path === "/api/academic-years/current") return ok(YEAR)
    if (path === "/api/exam-types") {
      return ok([{ id: "t1", name: "Annual", defaultWeight: 70 }])
    }
    return undefined
  }

  it("adds an exam from its type and opens it", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/exams") {
        return method === "POST" ? ok(exam({ id: "e2" })) : page([exam()])
      }
      return lists(path)
    })
    renderApp(<ExamsList />)

    expect(
      (await screen.findAllByRole("link", { name: "Half-yearly exam" })).length
    ).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole("button", { name: "Add exam" }))
    const sheet = await screen.findByRole("dialog", { name: "Add exam" })
    await within(sheet).findByRole("option", { name: "Annual" })
    await userEvent.selectOptions(
      within(sheet).getByLabelText("Type (optional)"),
      "t1"
    )
    // The type gives the name and weight.
    expect(within(sheet).getByLabelText<HTMLInputElement>("Name").value).toBe(
      "Annual"
    )
    expect(
      within(sheet).getByLabelText<HTMLInputElement>("Weight (%)").value
    ).toBe("70")
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      academicYearId: "y1",
      name: "Annual",
      examTypeId: "t1",
      termId: null,
      weight: 70,
      startDate: null,
      endDate: null,
    })
    await waitFor(() => expect(push).toHaveBeenCalledWith("/app/exams/e2"))
  })

  it("refuses a weight over 100 and explains a taken name", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/exams") {
        return method === "POST" ? fail(409, "EXAM_EXISTS") : page([exam()])
      }
      return lists(path)
    })
    renderApp(<ExamsList />)
    await screen.findAllByRole("link", { name: "Half-yearly exam" })
    await userEvent.click(screen.getByRole("button", { name: "Add exam" }))
    const sheet = await screen.findByRole("dialog", { name: "Add exam" })
    await userEvent.type(within(sheet).getByLabelText("Name"), "Annual")
    const weight = within(sheet).getByLabelText("Weight (%)")
    await userEvent.clear(weight)
    await userEvent.type(weight, "120")
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    expect(await within(sheet).findByText("Enter a valid number")).toBeTruthy()
    expect(api.writes()).toHaveLength(0)

    await userEvent.clear(weight)
    await userEvent.type(weight, "৩৩.৫")
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    expect(
      await within(sheet).findByText(/already has an exam with this name/)
    ).toBeTruthy()
    expect(api.writes()[0].body).toMatchObject({ weight: 33.5 })
  })

  it("keeps an exam that has marks", async () => {
    mockApi(({ method, path }) => {
      if (path === "/api/exams") return page([exam()])
      if (method === "DELETE") return fail(409, "EXAM_HAS_MARKS")
      return lists(path)
    })
    renderApp(<ExamsList />)
    const [menu] = await screen.findAllByRole("button", {
      name: "Actions for Half-yearly exam",
    })
    await userEvent.click(menu)
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete" })
    )
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" })
    )
    expect(
      await within(dialog).findByText(/Marks have been entered for this exam/)
    ).toBeTruthy()
  })
})

describe("ExamDetail", () => {
  function setup(
    subjects: object[],
    answer: Parameters<typeof mockApi>[0] = () => undefined
  ) {
    const api = mockApi((call) => {
      const own = answer(call)
      if (own) return own
      if (call.method !== "GET") return undefined
      if (call.path === "/api/exams/e1") return ok(exam())
      if (call.path === "/api/exams/e1/subjects") return ok(subjects)
      if (call.path === "/api/classes") return page(CLASSES)
      return undefined
    })
    renderApp(<ExamDetail id="e1" />)
    return api
  }

  it("warns while the school has no grading system", async () => {
    let systems: object[] = []
    const answer = ({ path }: { path: string }) =>
      path === "/api/grading-systems" ? ok(systems) : undefined
    setup([subject("s1", "Physics")], answer)
    const link = await screen.findByRole("link", { name: "Set up grading" })
    expect(link.getAttribute("href")).toBe("/app/exams/grading")
    cleanup()

    systems = [{ id: "g1", name: "GPA 5.0", isDefault: true }]
    const api = setup([subject("s1", "Physics")], answer)
    await screen.findByRole("list", { name: "Subjects of Class 9" })
    await waitFor(() =>
      expect(api.calls.some((c) => c.path === "/api/grading-systems")).toBe(
        true
      )
    )
    expect(screen.queryByRole("link", { name: "Set up grading" })).toBeNull()
  })

  it("changes one subject's marks and freezes those with marks", async () => {
    const api = setup([
      subject("s1", "Physics"),
      subject("s2", "Bangla", { hasMarks: true }),
    ])
    const list = await screen.findByRole("list", {
      name: "Subjects of Class 9",
    })
    expect(
      within(list).getAllByText("CQ 70 (pass 23) · MCQ 30 (pass 10)")
    ).toHaveLength(2)
    expect(within(list).getByText("Marks entered")).toBeTruthy()
    expect(
      screen.queryByRole("button", { name: "Actions for Bangla" })
    ).toBeNull()

    await userEvent.click(
      screen.getByRole("button", { name: "Actions for Physics" })
    )
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Edit marks" })
    )
    const sheet = await screen.findByRole("dialog", {
      name: "Physics in Class 9",
    })
    const [cqFull, mcqFull] = within(sheet).getAllByLabelText("Full")
    await userEvent.clear(cqFull)
    await userEvent.type(cqFull, "35")
    await userEvent.clear(mcqFull)
    await userEvent.type(mcqFull, "15")
    expect(within(sheet).getByText("50")).toBeTruthy()
    const pass = within(sheet).getByLabelText("Pass marks (optional)")
    await userEvent.clear(pass)
    await userEvent.type(pass, "60")
    const save = within(sheet).getByRole("button", { name: "Save changes" })
    await userEvent.click(save)
    expect(
      await within(sheet).findByText("Pass marks can't be more than full marks")
    ).toBeTruthy()
    expect(api.writes()).toHaveLength(0)

    await userEvent.clear(pass)
    await userEvent.click(save)
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/exams/e1/subjects/s1",
      body: {
        passMarks: null,
        components: [
          { component: "cq", fullMarks: 35, passMarks: 23 },
          { component: "mcq", fullMarks: 15, passMarks: 10 },
        ],
      },
    })
  })

  it("adds classes, naming one without a curriculum", async () => {
    const api = setup([subject("s1", "Physics")], ({ method, path }) =>
      method === "POST" && path === "/api/exams/e1/subjects"
        ? ok([subject("s1", "Physics")])
        : undefined
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Add classes" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Add classes" })
    // Class 9 sits it already.
    expect(within(sheet).queryByText("Class 9")).toBeNull()
    await userEvent.click(
      within(sheet).getByRole("checkbox", { name: "Class 10" })
    )
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({ classIds: ["c10"] })
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add classes" })).toBeNull()
    )
  })

  it("adds a class's missing subjects", async () => {
    const api = setup([subject("s1", "Physics")], ({ method, path }) =>
      method === "GET" && path === "/api/class-subjects"
        ? page([
            { id: "cs-s1", subject: { name: "Physics" } },
            { id: "cs-s3", subject: { name: "Biology" } },
          ])
        : undefined
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Add subjects" })
    )
    const sheet = await screen.findByRole("dialog", {
      name: "Add subjects to Class 9",
    })
    await userEvent.click(
      await within(sheet).findByRole("checkbox", { name: "Biology" })
    )
    expect(within(sheet).queryByText("Physics")).toBeNull()
    await userEvent.click(within(sheet).getByRole("button", { name: "Add" }))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({ classSubjectIds: ["cs-s3"] })
  })

  it("opens the exam for marks after asking", async () => {
    const api = setup([subject("s1", "Physics")])
    await userEvent.click(
      await screen.findByRole("button", { name: "Open for marks" })
    )
    const dialog = await screen.findByRole("alertdialog")
    expect(api.writes()).toHaveLength(0)
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Open for marks" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].path).toBe("/api/exams/e1/open")
  })
})
