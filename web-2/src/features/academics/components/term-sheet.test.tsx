import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import type { AcademicYear } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { TermSheet } from "./term-sheet"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

const session = {
  id: "y1",
  name: "2026",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
} as AcademicYear

function mockApi(answer: Response = json({ success: true, data: {} })) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(() => Promise.resolve(answer.clone()))
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => !!init?.method && init.method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { write }
}

function renderSheet(onOpenChange = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <TermSheet
          open
          onOpenChange={onOpenChange}
          session={session}
          term={null}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
  return onOpenChange
}

async function fill(name: string, start: string, end: string) {
  await userEvent.type(screen.getByLabelText("Name"), name)
  await userEvent.type(screen.getByLabelText("Starts"), start)
  await userEvent.type(screen.getByLabelText("Ends"), end)
  await userEvent.click(screen.getByRole("button", { name: "Add term" }))
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("TermSheet", () => {
  it("bounds the dates by the session and needs the end after the start", async () => {
    const { write } = mockApi()
    renderSheet()

    expect(screen.getByLabelText("Starts")).toHaveAttribute("min", "2026-01-01")
    expect(screen.getByLabelText("Ends")).toHaveAttribute("max", "2026-12-31")
    await fill("Half-yearly", "2026-06-30", "2026-01-01")

    expect(
      await screen.findByText("The end must come after the start")
    ).toBeInTheDocument()
    expect(write()).toBeUndefined()
  })

  it("adds a term to the session", async () => {
    const { write } = mockApi()
    const onOpenChange = renderSheet()

    await fill("Half-yearly", "2026-01-01", "2026-06-30")

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/terms")
    expect(JSON.parse(init.body as string)).toEqual({
      academicYearId: "y1",
      name: "Half-yearly",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
    })
  })

  it("explains dates another term already covers", async () => {
    mockApi(
      json(
        {
          success: false,
          statusCode: 409,
          message: 'The dates overlap the term "Annual"',
          code: "TERM_OVERLAP",
        },
        409
      )
    )
    renderSheet()

    await fill("Mid-year", "2026-06-01", "2026-07-31")

    expect(
      await screen.findByText(
        "These dates overlap another term of the session."
      )
    ).toBeInTheDocument()
  })
})
