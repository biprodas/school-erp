import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { downloadJobFile } from "~/features/jobs/jobs"
import { fail, mockApi, ok, renderApp } from "~/test/api"

import { DataExport } from "./data-export"

vi.mock("~/features/jobs/jobs", () => ({ downloadJobFile: vi.fn() }))
beforeEach(() => vi.mocked(downloadJobFile).mockClear())
afterEach(() => vi.unstubAllGlobals())

const item = (over: object = {}) => ({
  id: "j1",
  status: "succeeded",
  createdAt: "2026-12-30T06:00:00.000Z",
  finishedAt: "2026-12-30T06:01:00.000Z",
  tables: 61,
  rows: 1234,
  ...over,
})
const api = (list: () => object[], start = () => ok({}) as Response) =>
  mockApi(({ method, path }) => {
    if (path === "/api/settings/export") {
      return method === "GET" ? ok(list()) : start()
    }
    if (path === "/api/jobs/j1") return ok({ downloadUrl: "https://s3/zip" })
    return undefined
  })
const startButton = () =>
  screen.getByRole("button", { name: "Export all data" })

describe("the data export page", () => {
  it("starts an export and follows it until it can be downloaded", async () => {
    let list: object[] = []
    const { writes } = api(
      () => list,
      () => {
        list = [item({ status: "queued", tables: null, rows: null })]
        return ok(list[0])
      }
    )
    renderApp(<DataExport />)
    expect(await screen.findByText(/Nothing has been exported/)).toBeVisible()
    await userEvent.click(startButton())
    expect(await screen.findByText("Preparing the file…")).toBeVisible()
    expect(screen.getByText(/You can leave this page/)).toBeVisible()
    expect(startButton()).toBeDisabled()
    expect(writes()).toHaveLength(1)

    list = [item()]
    expect(
      await screen.findByText("61 spreadsheets, 1,234 rows", undefined, {
        timeout: 4000,
      })
    ).toBeVisible()
    expect(startButton()).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: /^Download/ }))
    await waitFor(() =>
      expect(downloadJobFile).toHaveBeenCalledWith("https://s3/zip")
    )
  })

  it("says when an export didn't finish or couldn't start", async () => {
    api(
      () => [item({ status: "failed", tables: null, rows: null })],
      () => fail(500, "INTERNAL")
    )
    renderApp(<DataExport />)
    expect(await screen.findByText(/didn't finish/)).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull()
    await userEvent.click(startButton())
    expect(await screen.findByRole("alert")).toBeVisible()
  })

  it("is closed to staff who aren't school admins", () => {
    const { calls } = api(() => [])
    renderApp(<DataExport />, "", ["settings:manage"])
    expect(screen.queryByRole("button")).toBeNull()
    expect(calls.some((c) => c.path === "/api/settings/export")).toBe(false)
  })
})
