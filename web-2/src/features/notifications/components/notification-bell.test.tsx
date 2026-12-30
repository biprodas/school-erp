import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import {
  resetUnsavedChanges,
  useUnsavedChanges,
} from "~/components/forms/unsaved-changes"
import { UnsavedChangesDialog } from "~/components/forms/unsaved-changes-dialog"
import { fail, mockApi, ok, renderApp } from "~/test/api"

import { NotificationBell } from "./notification-bell"

const push = vi.hoisted(() => vi.fn())
const search = vi.hoisted(() => ({ value: "" }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search.value),
}))
// The real Link needs the app router; this keeps its onNavigate contract.
vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    onNavigate,
    prefetch,
    ...props
  }: React.ComponentProps<"a"> & {
    href: string
    prefetch?: boolean
    onNavigate?: (event: { preventDefault: () => void }) => void
  }) => {
    void prefetch
    return (
      <a
        href={href}
        onClick={(event) => {
          onClick?.(event)
          event.preventDefault()
          let held = false
          onNavigate?.({ preventDefault: () => (held = true) })
          if (!held) push(href)
        }}
        {...props}
      />
    )
  },
}))

afterEach(() => {
  search.value = ""
  resetUnsavedChanges()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const row = (n: number, over: object = {}) => ({
  id: `n${n}`,
  type: "noticePublished",
  title: `Notice ${n}`,
  body: `Body ${n}`,
  link: `/notices/x${n}`,
  readAt: null as string | null,
  createdAt: "2026-12-01T04:00:00.000Z",
  ...over,
})

/** A backend holding `rows`, which marks them read as asked. */
function backend(rows: ReturnType<typeof row>[]) {
  const read = (r: (typeof rows)[number]) =>
    (r.readAt ??= "2026-12-02T04:00:00.000Z")
  return mockApi(({ method, path, query }) => {
    if (path === "/api/notifications/unread-count") {
      return ok({ unread: rows.filter((r) => !r.readAt).length })
    }
    if (path === "/api/notifications") {
      const page = Number(query.get("page"))
      const limit = Number(query.get("limit"))
      return ok(rows.slice((page - 1) * limit, page * limit), {
        page,
        limit,
        total: rows.length,
        totalPages: Math.ceil(rows.length / limit),
      })
    }
    if (method === "POST" && path === "/api/notifications/read-all") {
      rows.forEach(read)
      return ok({ updated: rows.length })
    }
    const one = /^\/api\/notifications\/(\w+)\/read$/.exec(path)
    if (method === "POST" && one) {
      read(rows.find((r) => r.id === one[1])!)
      return ok(null)
    }
    return undefined
  })
}

const openBell = async (name: string | RegExp = /^Notifications/) =>
  userEvent.click(await screen.findByRole("button", { name }))

it("counts the unread, opens one's link and marks it read", async () => {
  const api = backend([row(1), row(2, { readAt: "2026-12-01T05:00:00.000Z" })])
  renderApp(<NotificationBell area="staff" />)

  await openBell("Notifications, 1 unread")
  const link = await screen.findByRole("link", {
    name: /Notice 1\s*\(unread\)/,
  })
  expect(link.getAttribute("href")).toBe("/app/notices?notice=x1")
  expect(
    screen.getByRole("link", { name: /Notice 2/ }).textContent
  ).not.toContain("unread")
  await userEvent.click(link)

  expect(push).toHaveBeenCalledWith("/app/notices?notice=x1")
  await screen.findByRole("button", { name: "Notifications" })
  expect(api.writes().map((c) => c.path)).toEqual([
    "/api/notifications/n1/read",
  ])
  await waitFor(() => expect(screen.queryByRole("link")).toBeNull())
})

it("marks one without a link read and stays open", async () => {
  backend([row(1, { link: null })])
  renderApp(<NotificationBell area="portal" />)
  await openBell()
  await userEvent.click(await screen.findByRole("button", { name: /Notice 1/ }))
  await screen.findByRole("button", { name: "Notifications" })
  expect(screen.getByRole("button", { name: /Notice 1/ })).toBeTruthy()
  expect(push).not.toHaveBeenCalled()
})

it("keeps the child a family is looking at, unless the link names one", async () => {
  search.value = "child=s2"
  backend([row(1), row(2, { link: "/student/fees?child=s1" })])
  renderApp(<NotificationBell area="portal" />)
  await openBell()
  const href = async (name: RegExp) =>
    (await screen.findByRole("link", { name })).getAttribute("href")
  expect(await href(/Notice 1/)).toBe("/student/notices?notice=x1&child=s2")
  expect(await href(/Notice 2/)).toBe("/student/fees?child=s1")
})

it("marks all read", async () => {
  backend([row(1), row(2)])
  renderApp(<NotificationBell area="staff" />)
  await openBell("Notifications, 2 unread")
  const all = await screen.findByRole("button", { name: "Mark all read" })
  await userEvent.click(all)
  await screen.findByRole("button", { name: "Notifications" })
  await waitFor(() => expect(screen.queryByText(/\(unread\)/)).toBeNull())
  expect(all.hasAttribute("disabled")).toBe(true)
})

it("shows older ones on demand", async () => {
  backend(Array.from({ length: 12 }, (_, i) => row(i + 1)))
  renderApp(<NotificationBell area="staff" />)
  await openBell()
  const list = await screen.findByRole("list", { name: "Notifications" })
  expect(within(list).getAllByRole("listitem")).toHaveLength(10)
  await userEvent.click(screen.getByRole("button", { name: "Show older" }))
  await waitFor(() =>
    expect(within(list).getAllByRole("listitem")).toHaveLength(12)
  )
  expect(screen.queryByRole("button", { name: "Show older" })).toBeNull()
})

it("asks before leaving a form with unsaved changes", async () => {
  backend([row(1)])
  function Form() {
    useUnsavedChanges(true)
    return null
  }
  renderApp(
    <>
      <Form />
      <NotificationBell area="staff" />
      <UnsavedChangesDialog />
    </>
  )
  await openBell()
  await userEvent.click(await screen.findByRole("link", { name: /Notice 1/ }))
  expect(await screen.findByRole("alertdialog")).toBeTruthy()
  expect(push).not.toHaveBeenCalled()
})

it("says when there is nothing, and when loading failed", async () => {
  backend([])
  const { unmount } = renderApp(<NotificationBell area="staff" />)
  await openBell()
  expect(await screen.findByText("You're all caught up.")).toBeTruthy()
  unmount()

  mockApi(({ path }) =>
    path.startsWith("/api/notifications") ? fail(500, "OOPS") : undefined
  )
  renderApp(<NotificationBell area="staff" />)
  await openBell()
  expect(await screen.findByText("Couldn't load notifications.")).toBeTruthy()
})
