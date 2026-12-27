import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import type { AcademicYear } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { RolloverSheet } from "./rollover-sheet"
import { SessionSheet } from "./session-sheet"

const { trackJob } = vi.hoisted(() => ({ trackJob: vi.fn() }))
vi.mock("~/features/jobs/jobs", () => ({ trackJob }))

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

const session = (extra: Partial<AcademicYear> = {}) =>
  ({
    id: "y1",
    name: "2027",
    code: null,
    startDate: "2027-01-01",
    endDate: "2027-12-31",
    description: null,
    isActive: true,
    isCurrent: true,
    ...extra,
  }) as AcademicYear

function wrap(children: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

/** Records request bodies; answers with `answer` (or a 200 with data). */
function mockApi(answer?: (url: string) => Response) {
  const fetchMock = vi.fn((url: string) =>
    Promise.resolve(answer?.(url) ?? json({ success: true, data: { id: "x" } }))
  )
  vi.stubGlobal("fetch", fetchMock)
  const bodyOf = (n = 0) => {
    const [, init] = fetchMock.mock.calls[n] as unknown as [string, RequestInit]
    return JSON.parse(init.body as string) as Record<string, unknown>
  }
  return { fetchMock, bodyOf }
}

beforeEach(() => {
  resetUnsavedChanges()
  trackJob.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe("SessionSheet", () => {
  it("checks that the session ends after it starts", async () => {
    const { fetchMock } = mockApi()
    wrap(<SessionSheet open onOpenChange={() => {}} session={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "2027")
    await userEvent.type(screen.getByLabelText("Starts"), "2027-06-01")
    await userEvent.type(screen.getByLabelText("Ends"), "2027-01-01")
    await userEvent.click(screen.getByRole("button", { name: "Add session" }))

    expect(
      await screen.findByText("The end must come after the start")
    ).toBeInTheDocument()
    expect(screen.getByLabelText("Ends")).toHaveAttribute(
      "aria-invalid",
      "true"
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("explains an overlap the backend found", async () => {
    mockApi(() =>
      json(
        {
          success: false,
          statusCode: 409,
          code: "SESSION_OVERLAP",
          message: "x",
        },
        409
      )
    )
    wrap(<SessionSheet open onOpenChange={() => {}} session={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "2027")
    await userEvent.type(screen.getByLabelText("Starts"), "2027-01-01")
    await userEvent.type(screen.getByLabelText("Ends"), "2027-12-31")
    await userEvent.click(screen.getByRole("button", { name: "Add session" }))

    expect(
      await screen.findByText("These dates overlap another session.")
    ).toBeInTheDocument()
  })

  it("adds a session as current when asked", async () => {
    const { bodyOf } = mockApi()
    const onOpenChange = vi.fn()
    wrap(<SessionSheet open onOpenChange={onOpenChange} session={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "2027")
    await userEvent.type(screen.getByLabelText("Starts"), "2027-01-01")
    await userEvent.type(screen.getByLabelText("Ends"), "2027-12-31")
    await userEvent.click(
      screen.getByRole("switch", { name: /Make it the current session/ })
    )
    await userEvent.click(screen.getByRole("button", { name: "Add session" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(bodyOf()).toEqual({
      name: "2027",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      isActive: true,
      isCurrent: true,
    })
  })

  it("edits without touching which session is current", async () => {
    const { fetchMock, bodyOf } = mockApi()
    wrap(<SessionSheet open onOpenChange={() => {}} session={session()} />)

    expect(
      screen.queryByRole("switch", { name: /Make it the current session/ })
    ).toBeNull()
    const name = screen.getByLabelText("Name")
    await userEvent.clear(name)
    await userEvent.type(name, "2027-28")
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/academic-years/y1")
    expect(bodyOf()).not.toHaveProperty("isCurrent")
    expect(bodyOf()).toMatchObject({ name: "2027-28" })
  })
})

describe("RolloverSheet", () => {
  const sessions = [
    session({ id: "y0", name: "2026", isCurrent: false }),
    session({ id: "y1", name: "2027" }),
  ]
  const answer =
    (rollover: () => Response) =>
    (url: string): Response =>
      url.startsWith("/api/academic-years?")
        ? json({
            success: true,
            data: sessions,
            meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
          })
        : url.startsWith("/api/settings/display")
          ? json({
              success: true,
              data: {
                locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" },
              },
            })
          : rollover()

  async function chooseSource() {
    await userEvent.click(screen.getByRole("combobox", { name: "Copy from" }))
    await userEvent.click(await screen.findByRole("option", { name: /2026/ }))
  }

  it("asks for at least one part to copy", async () => {
    mockApi(answer(() => json({ success: true, data: { id: "job1" } }, 202)))
    wrap(<RolloverSheet open onOpenChange={() => {}} target={sessions[1]!} />)

    await chooseSource()
    await userEvent.click(screen.getByRole("checkbox", { name: /Sections/ }))
    await userEvent.click(screen.getByRole("checkbox", { name: /Curriculum/ }))
    await userEvent.click(screen.getByRole("button", { name: "Start copying" }))
    expect(await screen.findByText("Choose at least one")).toBeInTheDocument()
  })

  it("offers to add to a session that isn't empty", async () => {
    mockApi(
      answer(() =>
        json(
          {
            success: false,
            statusCode: 409,
            code: "ROLLOVER_TARGET_NOT_EMPTY",
            message: "x",
          },
          409
        )
      )
    )
    wrap(<RolloverSheet open onOpenChange={() => {}} target={sessions[1]!} />)

    await chooseSource()
    await userEvent.click(screen.getByRole("button", { name: "Start copying" }))
    expect(
      await screen.findByText(/This session already has some of this/)
    ).toBeInTheDocument()
  })

  it("starts the copy as a job it follows", async () => {
    const { fetchMock } = mockApi(
      answer(() => json({ success: true, data: { id: "job1" } }, 202))
    )
    const onOpenChange = vi.fn()
    wrap(
      <RolloverSheet open onOpenChange={onOpenChange} target={sessions[1]!} />
    )

    await chooseSource()
    await userEvent.click(screen.getByRole("switch", { name: /Add to what/ }))
    await userEvent.click(screen.getByRole("button", { name: "Start copying" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe("/api/academic-years/y1/rollover")
    expect(JSON.parse(init.body as string)).toEqual({
      fromYearId: "y0",
      include: { sections: true, curriculum: true, teachers: false },
      mode: "merge",
    })
    expect(trackJob).toHaveBeenCalledWith({
      id: "job1",
      label: "Copying into 2027",
    })
  })
})
