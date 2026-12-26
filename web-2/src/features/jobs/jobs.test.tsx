import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../messages/en.json"
import { toast } from "~/components/ui/toast"

import {
  JobProgress,
  JobWatcher,
  pollDelay,
  resetTrackedJobs,
  trackJob,
} from "./jobs"

const job = (status: string, extra: object = {}) => ({
  success: true,
  data: { id: "j1", status, progress: 40, downloadUrl: null, ...extra },
})

/** Answers `GET /api/jobs/j1` with each body in turn, then the last. */
function mockJob(...bodies: object[]) {
  let call = 0
  const fetchMock = vi.fn(() => {
    const body = bodies[Math.min(call++, bodies.length - 1)]
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    )
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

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

beforeEach(() => resetTrackedJobs())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("pollDelay", () => {
  it("starts at a second and settles at five", () => {
    expect(pollDelay(0)).toBe(1000)
    expect(pollDelay(2)).toBe(2250)
    expect(pollDelay(10)).toBe(5000)
  })
})

describe("JobProgress", () => {
  it("shows progress, then the download once the job is done", async () => {
    const fetchMock = mockJob(
      job("running"),
      job("succeeded", { progress: 100, downloadUrl: "https://files.test/x" })
    )
    wrap(<JobProgress jobId="j1" label="Exporting students" />)

    expect(await screen.findByText("40%")).toBeInTheDocument()
    expect(
      await screen.findByRole("button", { name: "Download" }, { timeout: 3000 })
    ).toBeInTheDocument()
    expect(screen.getByText("Exporting students: done")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith("/api/jobs/j1", expect.anything())
  })

  it("says when the job failed", async () => {
    mockJob(job("failed", { error: "boom" }))
    wrap(<JobProgress jobId="j1" label="Importing" />)
    expect(
      await screen.findByText("Importing: failed. Try again.")
    ).toBeInTheDocument()
  })
})

describe("JobWatcher", () => {
  it("tells when a tracked job is done, with its download", async () => {
    mockJob(job("succeeded", { downloadUrl: "https://files.test/x" }))
    const add = vi.spyOn(toast, "add")
    trackJob({ id: "j1", label: "Report cards" })
    wrap(<JobWatcher />)

    await waitFor(() =>
      expect(add).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Report cards: done",
          type: "success",
          actionProps: expect.objectContaining({ children: "Download" }),
        })
      )
    )
  })
})
