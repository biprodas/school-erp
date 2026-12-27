import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { toast } from "~/components/ui/toast"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { leaveDays, LeaveRequests } from "./leave-requests"

beforeEach(() => resetUnsavedChanges())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const LEAVE = {
  id: "l1",
  enrollmentId: "e1",
  studentId: "s1",
  student: { id: "s1", fullName: "Rina Akter" },
  enrollment: {
    id: "e1",
    section: { id: "sa", name: "A", schoolClass: { name: "Class 6" } },
  },
  fromDate: "2026-12-20",
  toDate: "2026-12-22",
  reason: "Fever",
  attachmentFileId: "f1",
  status: "pending",
  decisionNote: null,
}

describe("leaveDays", () => {
  it("counts both ends", () => {
    expect(leaveDays("2026-12-20", "2026-12-22")).toBe(3)
    expect(leaveDays("2026-12-20", "2026-12-20")).toBe(1)
  })
})

describe("LeaveRequests", () => {
  it("approves a request and says how many registers changed", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/student-leaves" && method === "GET") {
        return page([LEAVE])
      }
      if (path === "/api/student-leaves/l1/approve") {
        return ok({ ...LEAVE, status: "approved", registersUpdated: 2 })
      }
      return undefined
    })
    const added = vi.spyOn(toast, "add")
    renderApp(<LeaveRequests />)

    expect(
      (await screen.findAllByText("20 Dec 2026 to 22 Dec 2026")).length
    ).toBeGreaterThan(0)
    expect(screen.getAllByText("3 days").length).toBeGreaterThan(0)
    const [approve] = screen.getAllByRole("button", {
      name: "Approve leave for Rina Akter",
    })
    await userEvent.click(approve)
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Approve" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/student-leaves/l1/approve",
      body: {},
    })
    await waitFor(() =>
      expect(added).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Leave approved",
          description: "2 taken registers now show Leave.",
        })
      )
    )
  })

  it("rejects with a reason, and explains when it isn't theirs to decide", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/student-leaves" && method === "GET") {
        return page([LEAVE])
      }
      if (path === "/api/student-leaves/l1/reject") {
        return fail(403, "NOT_CLASS_TEACHER")
      }
      return undefined
    })
    renderApp(<LeaveRequests />)

    const [reject] = await screen.findAllByRole("button", {
      name: "Reject leave for Rina Akter",
    })
    await userEvent.click(reject)
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.type(within(dialog).getByLabelText("Reason"), "No note")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Reject" })
    )

    expect(
      await within(dialog).findByText(
        "Only the section's class teacher decides this request."
      )
    ).toBeTruthy()
    expect(api.writes()[0]).toMatchObject({ body: { note: "No note" } })
  })

  it("enters a request for the student's current class", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/students") {
        return page([{ id: "s1", fullName: "Rina Akter" }])
      }
      if (path === "/api/enrollments") {
        return page([
          {
            id: "e1",
            schoolClass: { name: "Class 6" },
            section: { name: "A" },
          },
        ])
      }
      if (method === "POST" && path === "/api/student-leaves") {
        return ok({ ...LEAVE, attachmentFileId: null })
      }
      return undefined
    })
    renderApp(<LeaveRequests />)

    await userEvent.click(
      (await screen.findAllByRole("button", { name: "New request" }))[0]
    )
    const sheet = await screen.findByRole("dialog")
    await userEvent.click(
      within(sheet).getByRole("combobox", { name: /Student/ })
    )
    await userEvent.click(
      await screen.findByRole("option", { name: /Rina Akter/ })
    )
    expect(await within(sheet).findByText("Class 6 – A")).toBeTruthy()
    await userEvent.type(
      within(sheet).getByLabelText("First day"),
      "2026-12-28"
    )
    await userEvent.type(within(sheet).getByLabelText("Reason"), "Wedding")
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Add request" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0].body).toEqual({
      enrollmentId: "e1",
      fromDate: "2026-12-28",
      reason: "Wedding",
    })
  })
})
