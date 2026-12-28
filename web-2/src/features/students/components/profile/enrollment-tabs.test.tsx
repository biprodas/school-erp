import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../../messages/en.json"
import type { StudentEnrollment } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { authKeys } from "~/features/auth/api"

import { SubjectsTab } from "./subjects-tab"
import { TransfersTab } from "./transfers-tab"

const ok = (data: unknown, meta?: unknown) =>
  new Response(
    JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    }
  )
const page = (items: unknown[]) =>
  ok(items, { page: 1, limit: 100, total: items.length, totalPages: 1 })

const ENROLLMENT = {
  id: "e1",
  academicYearId: "y1",
  academicYear: { name: "2026" },
  classId: "c9",
  schoolClass: { name: "Class 9" },
  sectionId: "secA",
  section: { name: "A", shift: { name: "Morning" } },
  subjectGroupId: "gSci",
  subjectGroup: { name: "Science" },
  rollNo: "7",
  status: "active",
} as unknown as StudentEnrollment

const cs = (
  id: string,
  name: string,
  subjectType: string,
  subjectGroupId: string | null = null
) => ({
  id: `cs-${id}`,
  subjectId: id,
  subject: { name },
  subjectType,
  subjectGroupId,
})

const CLASS_SUBJECTS = [
  cs("bn", "Bangla", "compulsory"),
  cs("phy", "Physics", "compulsory", "gSci"),
  cs("acc", "Accounting", "compulsory", "gBus"),
  cs("hm", "Higher Math", "fourth", "gSci"),
  cs("agri", "Agriculture", "optional"),
  cs("art", "Fine Arts", "elective"),
]

function mockApi(choices: unknown[]) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const { pathname } = new URL(url, "http://school.test")
    if (init?.method && init.method !== "GET") {
      return Promise.resolve(ok({ id: "new", section: { name: "B" } }))
    }
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        ok({ isAdmin: true, permissions: [], plan: { modules: [] } })
      )
    }
    if (pathname === "/api/settings/display") {
      return Promise.resolve(
        ok({ locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" } })
      )
    }
    if (pathname === "/api/class-subjects") {
      return Promise.resolve(page(CLASS_SUBJECTS))
    }
    if (pathname === "/api/class-subject-groups")
      return Promise.resolve(page([]))
    if (pathname === "/api/enrollments/e1/subjects") {
      return Promise.resolve(ok(choices))
    }
    if (pathname === "/api/enrollments/e1/transfers") {
      return Promise.resolve(
        ok([
          {
            id: "t1",
            effectiveDate: "2026-02-01",
            fromSection: { name: "B" },
            toSection: { name: "A" },
            fromRollNo: "3",
            reason: "Moved to the morning shift",
          },
        ])
      )
    }
    if (pathname === "/api/sections") {
      return Promise.resolve(
        page([
          { id: "secA", name: "A", isActive: true, shift: null },
          { id: "secB", name: "B", isActive: true, shift: { name: "Day" } },
          { id: "secC", name: "C", isActive: false, shift: null },
        ])
      )
    }
    return Promise.resolve(page([]))
  })
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => !!init?.method && init.method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { write }
}

function renderWith(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(authKeys.me, {
    isAdmin: true,
    permissions: [],
    plan: { modules: [] },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("SubjectsTab", () => {
  it("lists the group's compulsory subjects and offers only the group's choices", async () => {
    const { write } = mockApi([
      {
        id: "l1",
        subjectId: "agri",
        subject: { name: "Agriculture" },
        isFourthSubject: false,
      },
    ])
    renderWith(<SubjectsTab studentId="s1" enrollment={ENROLLMENT} />)

    const everyone = await screen.findByRole("region", {
      name: "Taken by everyone",
    })
    expect(await within(everyone).findByText("Bangla")).toBeTruthy()
    expect(within(everyone).getByText("Physics")).toBeTruthy()
    // Another group's compulsory subject isn't the student's.
    expect(within(everyone).queryByText("Accounting")).toBeNull()

    await userEvent.click(
      await screen.findByRole("button", { name: "Add subject" })
    )
    const select = await screen.findByLabelText("Subject")
    const offered = within(select)
      .getAllByRole("option")
      .map((o) => o.textContent)
    // Already chosen (Agriculture) and compulsory ones aren't offered.
    expect(offered).toEqual([
      "Choose a subject",
      "Higher Math (4th subject)",
      "Fine Arts (Elective)",
    ])

    // An elective can't be the 4th subject; Higher Math can.
    await userEvent.selectOptions(select, "art")
    expect(
      screen.getByRole("checkbox", { name: /Take it as the 4th subject/ })
    ).toHaveProperty("ariaDisabled", "true")
    await userEvent.selectOptions(select, "hm")
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Take it as the 4th subject/ })
    )
    await userEvent.click(screen.getByRole("button", { name: "Add" }))

    await waitFor(() => expect(write()).toBeTruthy())
    const [url, init] = write()!
    expect(url).toBe("/api/enrollments/e1/subjects")
    expect(JSON.parse(init.body as string)).toEqual({
      subjectId: "hm",
      isFourthSubject: true,
    })
  })
})

describe("TransfersTab", () => {
  it("shows past moves and moves the student to another active section", async () => {
    const { write } = mockApi([])
    renderWith(<TransfersTab enrollment={ENROLLMENT} />)

    expect(await screen.findByText("Moved to the morning shift")).toBeTruthy()
    expect(screen.getByText("Roll was 3")).toBeTruthy()

    await userEvent.click(
      screen.getByRole("button", { name: "Move to another section" })
    )
    const select = await screen.findByLabelText("New section")
    await screen.findByRole("option", { name: "B (Day)" })
    // Not the current section, nor one switched off.
    expect(within(select).queryByRole("option", { name: "A" })).toBeNull()
    expect(within(select).queryByRole("option", { name: "C" })).toBeNull()

    await userEvent.selectOptions(select, "secB")
    await userEvent.type(screen.getByLabelText("Reason (optional)"), "Shift")
    await userEvent.click(screen.getByRole("button", { name: "Move" }))

    await waitFor(() => expect(write()).toBeTruthy())
    const [url, init] = write()!
    expect(url).toBe("/api/enrollments/e1/transfer")
    expect(JSON.parse(init.body as string)).toEqual({
      sectionId: "secB",
      reason: "Shift",
    })
  })
})
