import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { fail, mockApi, ok } from "~/test/api"

import { renderConsole, SUPPORT } from "../../test"
import { ConsoleHome } from "./console-home"

afterEach(() => vi.unstubAllGlobals())

const API = "https://api.example.test"
const tab = () => ({
  opener: {} as object | null,
  location: { replace: vi.fn() },
  close: vi.fn(),
})

it("links only to what the person may open", () => {
  mockApi(() => undefined)
  renderConsole(<ConsoleHome apiOrigin={API} />, SUPPORT)
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href"))
  ).toEqual(["/schools", "/plans", "/audit-log"])
  expect(screen.queryByRole("button")).toBeNull()
})

it("opens the job dashboard on the API's own address", async () => {
  const opened = tab()
  vi.stubGlobal(
    "open",
    vi.fn(() => opened)
  )
  mockApi(({ path }) =>
    path === "/api/platform/queues/ticket"
      ? ok({ url: "/api/platform/queues/board?ticket=t", expiresIn: 60 })
      : undefined
  )
  renderConsole(<ConsoleHome apiOrigin={API} />)
  await userEvent.click(screen.getByRole("button", { name: /job dashboard/ }))
  await waitFor(() =>
    expect(opened.location.replace).toHaveBeenCalledWith(
      `${API}/api/platform/queues/board?ticket=t`
    )
  )
  expect(opened.opener).toBeNull()
})

it("closes the tab and says so when there is no dashboard", async () => {
  const opened = tab()
  vi.stubGlobal(
    "open",
    vi.fn(() => opened)
  )
  mockApi(({ method }) =>
    method === "POST" ? fail(404, "QUEUE_BOARD_DISABLED") : undefined
  )
  renderConsole(<ConsoleHome apiOrigin={API} />)
  await userEvent.click(screen.getByRole("button", { name: /job dashboard/ }))
  expect(await screen.findByRole("alert")).toHaveTextContent("no dashboard")
  expect(opened.close).toHaveBeenCalled()
})
