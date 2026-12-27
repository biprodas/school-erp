import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { AdmitForm } from "./admit-form"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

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

function mockApi() {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >((url, init) => {
    const { pathname, searchParams } = new URL(url, "http://school.test")
    if (init?.method && init.method !== "GET") {
      return Promise.resolve(json({ success: true, data: {} }))
    }
    if (pathname === "/api/settings/display") {
      return Promise.resolve(
        json({
          success: true,
          data: {
            locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" },
          },
        })
      )
    }
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        json({
          success: true,
          data: { isAdmin: true, permissions: [], plan: { modules: [] } },
        })
      )
    }
    if (pathname === "/api/admissions/options") {
      return Promise.resolve(
        json({ success: true, data: { allowManualStudentId: false } })
      )
    }
    if (pathname === "/api/academic-years/current") {
      return Promise.resolve(
        json({ success: true, data: { id: "y1", name: "2026" } })
      )
    }
    if (pathname === "/api/guardians" && searchParams.get("phone")) {
      return Promise.resolve(
        page([{ id: "g1", name: "Karim Ahmed", phone: "+8801711000000" }])
      )
    }
    return Promise.resolve(page([]))
  })
  vi.stubGlobal("fetch", fetchMock)
  const writes = () =>
    fetchMock.mock.calls.filter(
      ([, init]) => !!init?.method && init.method !== "GET"
    )
  return { writes }
}

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <AdmitForm />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("AdmitForm", () => {
  it("stays on a step until its required fields are filled; Enter never admits", async () => {
    const { writes } = mockApi()
    renderForm()

    expect(
      await screen.findByText(/student ID comes from the school's numbering/)
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Next" }))
    expect((await screen.findAllByText("Fill this in")).length).toBe(2)
    expect(
      screen.getByRole("heading", { name: "Who is being admitted" })
    ).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText("First name"), "Rafi")
    await userEvent.type(screen.getByLabelText("Last name"), "Ahmed{Enter}")
    expect(
      await screen.findByRole("heading", { name: "Class and section" })
    ).toBeInTheDocument()
    expect(writes()).toEqual([])
  })
})
