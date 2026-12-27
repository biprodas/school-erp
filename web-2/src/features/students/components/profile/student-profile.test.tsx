import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { withNuqsTestingAdapter } from "nuqs/adapters/testing"
import { afterEach, describe, expect, it, vi } from "vitest"

import en from "../../../../../messages/en.json"
import { authKeys } from "~/features/auth/api"

import { StudentProfile } from "./student-profile"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app/students/s1",
}))

const json = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

const STUDENT = {
  id: "s1",
  admissionNumber: "2026-0001",
  firstName: "Rafiq",
  lastName: "Ahmed",
  fullName: "Rafiq Ahmed",
  nameBn: null,
  status: "active",
  photoUrl: null,
  dob: "2014-03-02",
  gender: "male",
}
const ENROLLMENT = {
  id: "e1",
  academicYear: { name: "2026", isCurrent: true },
  schoolClass: { name: "Class 6" },
  section: { name: "A" },
  rollNo: "12",
  status: "active",
}

/** The overview as the API cuts it down for what the caller may read. */
const overview = (access: { medical?: boolean; notes?: boolean }) => ({
  profile: STUDENT,
  currentEnrollment: ENROLLMENT,
  enrollments: [ENROLLMENT],
  statusHistory: [],
  guardians: [],
  medical: access.medical ? { recorded: true } : null,
  documents: null,
  notes: access.notes ? { count: 2 } : null,
  attendance: null,
  results: null,
})

function setup(access: { medical?: boolean; notes?: boolean }) {
  const fetchMock = vi.fn((url: string) => {
    const { pathname } = new URL(url, "http://school.test")
    if (pathname === "/api/students/s1/overview") {
      return Promise.resolve(json(overview(access)))
    }
    if (pathname === "/api/settings/display") {
      return Promise.resolve(
        json({ locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" } })
      )
    }
    if (pathname === "/api/students/s1/medical-record") {
      return Promise.resolve(
        json({ id: "m1", allergies: "Peanuts", heightCm: "140.00" })
      )
    }
    return Promise.resolve(json([]))
  })
  vi.stubGlobal("fetch", fetchMock)

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(authKeys.me, {
    isAdmin: true,
    permissions: [],
    plan: { modules: [] },
  })
  const Nuqs = withNuqsTestingAdapter()
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <Nuqs>
          <StudentProfile id="s1" />
        </Nuqs>
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
  const calledFor = (path: string) =>
    fetchMock.mock.calls.some(
      ([url]) => new URL(url, "http://school.test").pathname === path
    )
  return { calledFor }
}

afterEach(() => vi.unstubAllGlobals())

describe("StudentProfile", () => {
  it("shows the student with their class, and only the tabs they may read", async () => {
    setup({ notes: true })

    expect(
      await screen.findByRole("heading", { name: "Rafiq Ahmed" })
    ).toBeTruthy()
    expect(screen.getByText("ID 2026-0001")).toBeTruthy()
    expect(screen.getByText("Roll 12")).toBeTruthy()
    expect(screen.getByRole("tab", { name: /Notes/ })).toBeTruthy()
    // The API left these out, so their tabs aren't offered.
    expect(screen.queryByRole("tab", { name: "Medical" })).toBeNull()
    expect(screen.queryByRole("tab", { name: /Documents/ })).toBeNull()
  })

  it("reads the medical record only when its tab is opened", async () => {
    const { calledFor } = setup({ medical: true })

    const tab = await screen.findByRole("tab", { name: "Medical" })
    // Reading it is audited, so the profile alone doesn't fetch it.
    expect(calledFor("/api/students/s1/medical-record")).toBe(false)

    await userEvent.click(tab)
    expect(await screen.findByText("Peanuts")).toBeTruthy()
    expect(screen.getByText("140 cm")).toBeTruthy()
    await waitFor(() =>
      expect(calledFor("/api/students/s1/medical-record")).toBe(true)
    )
  })
})
