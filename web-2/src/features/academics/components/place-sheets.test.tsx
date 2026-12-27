import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import type { Period } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { PeriodSheet, RoomSheet, ShiftSheet } from "./place-sheets"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

function mockApi(answer: Response = json({ success: true, data: {} })) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >(() => Promise.resolve(answer.clone()))
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => init && (init as RequestInit).method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { write }
}

function renderWith(sheet: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        {sheet}
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("ShiftSheet", () => {
  it("needs the shift to end after it starts", async () => {
    const { write } = mockApi()
    renderWith(<ShiftSheet open onOpenChange={vi.fn()} item={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "Morning")
    await userEvent.type(screen.getByLabelText("Starts"), "12:00")
    await userEvent.type(screen.getByLabelText("Ends"), "07:00")
    await userEvent.click(screen.getByRole("button", { name: "Add" }))

    expect(
      await screen.findByText("The end must come after the start")
    ).toBeInTheDocument()
    expect(write()).toBeUndefined()
  })

  it("adds a shift", async () => {
    const { write } = mockApi()
    const onOpenChange = vi.fn()
    renderWith(<ShiftSheet open onOpenChange={onOpenChange} item={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "Morning")
    await userEvent.type(screen.getByLabelText("Starts"), "07:00")
    await userEvent.type(screen.getByLabelText("Ends"), "12:00")
    await userEvent.click(screen.getByRole("button", { name: "Add" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/shifts")
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Morning",
      startTime: "07:00",
      endTime: "12:00",
    })
  })
})

describe("RoomSheet", () => {
  it("explains a name already in use", async () => {
    mockApi(
      json(
        {
          success: false,
          statusCode: 409,
          message: "Room name already in use",
          code: "ROOM_NAME_TAKEN",
        },
        409
      )
    )
    renderWith(<RoomSheet open onOpenChange={vi.fn()} item={null} />)

    await userEvent.type(screen.getByLabelText("Name"), "101")
    await userEvent.click(screen.getByRole("button", { name: "Add" }))

    expect(
      await screen.findByText("There is already a room with this name.")
    ).toBeInTheDocument()
  })
})

describe("PeriodSheet", () => {
  it("edits a period, showing its times without seconds", async () => {
    const { write } = mockApi()
    const onOpenChange = vi.fn()
    const first = {
      id: "p1",
      name: "1st period",
      startTime: "08:00:00",
      endTime: "08:45:00",
      displayOrder: 1,
      isActive: true,
    } as Period
    renderWith(<PeriodSheet open onOpenChange={onOpenChange} item={first} />)

    expect(screen.getByLabelText("Starts (optional)")).toHaveValue("08:00")
    await userEvent.click(screen.getByRole("switch"))
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/periods/p1")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body as string)).toEqual({
      name: "1st period",
      isActive: false,
      displayOrder: 1,
      startTime: "08:00",
      endTime: "08:45",
    })
  })
})
