import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import type { ClassSubject } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { ClassSubjectSheet } from "./class-subject-sheet"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
const page = (data: unknown[]) =>
  json({
    success: true,
    data,
    meta: { page: 1, limit: 100, total: data.length, totalPages: 1 },
  })

const physics = {
  id: "cs1",
  classId: "c9",
  subjectId: "s1",
  academicYearId: "y1",
  subject: { id: "s1", name: "Physics" },
  subjectType: "compulsory",
  subjectGroupId: null,
  weeklyClasses: 4,
  fullMarks: 100,
  passMarks: 33,
  components: [
    { id: "p1", component: "cq", fullMarks: 75, passMarks: 25, sortOrder: 0 },
    { id: "p2", component: "mcq", fullMarks: 25, passMarks: 8, sortOrder: 1 },
  ],
} as unknown as ClassSubject

function mockApi() {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >((url) => {
    const { pathname } = new URL(url, "http://school.test")
    if (pathname === "/api/subject-groups") return Promise.resolve(page([]))
    if (pathname === "/api/subjects") {
      return Promise.resolve(
        page([{ id: "s2", name: "Chemistry", code: null }])
      )
    }
    return Promise.resolve(json({ success: true, data: physics }))
  })
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => init && (init as RequestInit).method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { fetchMock, write }
}

function renderSheet(
  classSubject: ClassSubject | null,
  onOpenChange = vi.fn()
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <ClassSubjectSheet
          open
          onOpenChange={onOpenChange}
          classSubject={classSubject}
          classId="c9"
          className="Class 9"
          academicYearId="y1"
        />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
  return onOpenChange
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("ClassSubjectSheet", () => {
  it("checks a part's pass marks and repeated parts before saving", async () => {
    const { write } = mockApi()
    renderSheet(physics)

    const pass = screen.getByLabelText("Pass", { selector: "#cs-part-0-pass" })
    await userEvent.clear(pass)
    await userEvent.type(pass, "90")
    await userEvent.selectOptions(screen.getByLabelText("Part 2"), "cq")
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    expect(
      await screen.findByText("Pass marks can't be more than full marks")
    ).toBeInTheDocument()
    expect(screen.getByText("Each part can be used once")).toBeInTheDocument()
    expect(write()).toBeUndefined()
  })

  it("adds a subject with its parts in one request", async () => {
    const { write } = mockApi()
    const onOpenChange = renderSheet(null)

    await userEvent.click(screen.getByRole("combobox", { name: "Subject" }))
    await userEvent.click(
      await screen.findByRole("option", { name: /Chemistry/ })
    )
    await userEvent.click(screen.getByRole("button", { name: "Add part" }))
    await userEvent.type(
      screen.getByLabelText("Full", { selector: "#cs-part-0-full" }),
      "70"
    )
    await userEvent.click(screen.getByRole("button", { name: "Add part" }))
    await userEvent.type(
      screen.getByLabelText("Full", { selector: "#cs-part-1-full" }),
      "30"
    )
    expect(screen.getByText("100")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Add subject" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/class-subjects")
    expect(JSON.parse(init.body as string)).toEqual({
      classId: "c9",
      academicYearId: "y1",
      subjectId: "s2",
      subjectType: "compulsory",
      components: [
        { component: "cq", fullMarks: 70, passMarks: null, sortOrder: 0 },
        { component: "mcq", fullMarks: 30, passMarks: null, sortOrder: 1 },
      ],
    })
  })

  it("edits a subject, replacing its parts in the same request", async () => {
    const { write } = mockApi()
    const onOpenChange = renderSheet(physics)

    await userEvent.click(screen.getByRole("button", { name: "Remove part 2" }))
    const full = screen.getByLabelText("Full", { selector: "#cs-part-0-full" })
    await userEvent.clear(full)
    await userEvent.type(full, "100")
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/class-subjects/cs1")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body as string)).toEqual({
      subjectType: "compulsory",
      subjectGroupId: null,
      weeklyClasses: 4,
      passMarks: 33,
      components: [
        { component: "cq", fullMarks: 100, passMarks: 25, sortOrder: 0 },
      ],
    })
  })
})
