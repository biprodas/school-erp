import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { toast } from "~/components/ui/toast"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { PortalLeave } from "./portal-leave"

const nav = vi.hoisted(() => ({ child: "" }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.child),
  usePathname: () => "/student/attendance/leave",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))

beforeEach(() => {
  nav.child = ""
  resetUnsavedChanges()
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-15T06:00:00Z") })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const leave = (id: string, extra: object = {}) => ({
  id,
  fromDate: "2026-12-20",
  toDate: "2026-12-22",
  reason: "Fever",
  status: "pending",
  hasAttachment: false,
  decisionNote: null,
  decidedAt: null,
  createdAt: "2026-12-14T04:00:00.000Z",
  ...extra,
})
const BASE = "/api/portal/children/s1/leave"

function backend(list: object[], write?: (path: string) => Response) {
  return mockApi(({ path, method }) => {
    if (path === "/api/portal/children") {
      return ok([
        {
          studentId: "s1",
          name: "Rafi Ahmed",
          nameBn: null,
          enrollment: { id: "e1" },
        },
        { studentId: "s2", name: "Nusrat", nameBn: null, enrollment: null },
      ])
    }
    if (method === "GET" && path === BASE) return page(list)
    if (method === "POST") return write?.(path)
  })
}

const NOTE = new File(["x"], "note.pdf", { type: "application/pdf" })

async function fill(file?: File) {
  await userEvent.click(
    await screen.findByRole("button", { name: "Apply for leave" })
  )
  const form = await screen.findByRole("dialog", {
    name: "Leave for Rafi Ahmed",
  })
  await userEvent.type(within(form).getByLabelText("Reason"), "Fever")
  if (file) {
    await userEvent.upload(
      within(form).getByLabelText(/Doctor's note or letter/),
      file
    )
    expect(within(form).getByText("note.pdf")).toBeTruthy()
  }
  return form
}
const send = (form: HTMLElement) =>
  userEvent.click(within(form).getByRole("button", { name: "Send request" }))

it("sends a request for today with its file", async () => {
  const { writes } = backend([], () => ok(leave("l1")))
  const added = vi.spyOn(toast, "add")
  renderApp(<PortalLeave />)
  expect(await screen.findByText("No leave requests")).toBeTruthy()
  await send(await fill(NOTE))
  await waitFor(() =>
    expect(added).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Request sent to the class teacher" })
    )
  )
  expect(writes().map((c) => c.path)).toEqual([BASE, `${BASE}/l1/attachment`])
  expect(writes()[0]!.body).toEqual({ fromDate: "2026-12-15", reason: "Fever" })
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
})

it("says so when the request went but its file didn't", async () => {
  backend([], (path) =>
    path === BASE ? ok(leave("l1")) : fail(500, "INTERNAL")
  )
  const added = vi.spyOn(toast, "add")
  renderApp(<PortalLeave />)
  await send(await fill(NOTE))
  await waitFor(() =>
    expect(added).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        title: expect.stringContaining("the file wasn't added") as string,
      })
    )
  )
})

it("keeps the form open when the days are already covered", async () => {
  backend([], () => fail(409, "LEAVE_OVERLAPS"))
  renderApp(<PortalLeave />)
  const form = await fill()
  await send(form)
  expect(
    await within(form).findByText(
      "Another request already covers some of these days."
    )
  ).toBeTruthy()
})

it("shows each request's answer, and changes only waiting ones", async () => {
  const { writes } = backend(
    [
      leave("l1"),
      leave("l2", {
        toDate: "2026-12-20",
        status: "rejected",
        decisionNote: "Exam day",
        decidedAt: "2026-12-14T05:00:00.000Z",
        hasAttachment: true,
      }),
    ],
    () => ok(leave("l1", { status: "cancelled" }))
  )
  renderApp(<PortalLeave />)
  const list = await screen.findByRole("list", { name: "Leave requests" })
  const [waiting, rejected] = within(list).getAllByRole("listitem")
  expect(rejected!.textContent).toContain("Class teacher: Exam day")
  expect(
    within(rejected!).getByRole("button", { name: "Open file" })
  ).toBeTruthy()
  expect(
    within(rejected!).queryByRole("button", { name: "Withdraw" })
  ).toBeNull()

  await userEvent.click(
    within(waiting!).getByRole("button", { name: "Add a file" })
  )
  await userEvent.upload(
    await within(waiting!).findByLabelText(/Choose a doctor's note/),
    NOTE
  )
  await waitFor(() =>
    expect(writes().at(-1)?.path).toBe(`${BASE}/l1/attachment`)
  )
  await userEvent.click(
    within(waiting!).getByRole("button", { name: "Withdraw" })
  )
  const ask = await screen.findByRole("alertdialog")
  expect(ask.textContent).toContain("20 Dec 2026 to 22 Dec 2026")
  await userEvent.click(within(ask).getByRole("button", { name: "Withdraw" }))
  await waitFor(() => expect(writes().at(-1)?.path).toBe(`${BASE}/l1/cancel`))
})

it("offers no form for a child without a class", async () => {
  nav.child = "child=s2"
  backend([])
  renderApp(<PortalLeave />)
  expect(await screen.findByText(/Nusrat isn't in a class/)).toBeTruthy()
  expect(screen.queryByRole("button", { name: "Apply for leave" })).toBeNull()
})
