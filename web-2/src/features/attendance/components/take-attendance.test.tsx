import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, renderApp, type ApiCall } from "~/test/api"

import { TakeAttendance } from "./take-attendance"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const STATUSES = [
  ["present", "Present", "P", "present"],
  ["absent", "Absent", "A", "absent"],
  ["late", "Late", "L", "late"],
  ["leave", "Leave", "LV", "leave"],
  ["half_day", "Half-day", "H", "half_day"],
].map(([code, labelEn, symbol, countsAs], i) => ({
  code,
  labelEn,
  labelBn: "",
  symbol,
  countsAs,
  sortOrder: i + 1,
  isSystem: true,
  isActive: true,
}))

const BOARD = {
  date: "2026-12-27",
  academicYearId: "y1",
  mode: "day",
  periods: [],
  weekend: false,
  rows: [
    {
      sectionId: "s6a",
      sectionName: "A",
      classId: "c6",
      className: "Class 6",
      status: "pending",
      holiday: null,
      registers: 0,
      submittedAt: null,
      takenBy: null,
    },
    {
      sectionId: "s7a",
      sectionName: "A",
      classId: "c7",
      className: "Class 7",
      status: "submitted",
      holiday: null,
      registers: 1,
      submittedAt: "2026-12-27T03:10:00.000Z",
      takenBy: "u1",
    },
  ],
  totals: { sections: 2, submitted: 1, pending: 1, holiday: 0 },
}

const student = (
  id: string,
  name: string,
  roll: string,
  extra: object = {}
) => ({
  enrollmentId: id,
  studentId: `st-${id}`,
  admissionNumber: `ID-${id}`,
  name,
  nameBn: null,
  rollNo: roll,
  status: "present",
  remark: null,
  onLeave: false,
  recorded: false,
  active: true,
  ...extra,
})

const roster = (extra: object = {}) => ({
  section: { id: "s6a", name: "A", classId: "c6", className: "Class 6" },
  date: "2026-12-27",
  periodId: null,
  dayOff: null,
  locked: false,
  register: null,
  students: [
    student("e1", "Rina Akter", "1"),
    student("e2", "Rafi Ahmed", "2"),
    student("e3", "Mina Das", "3", { status: "leave", onLeave: true }),
  ],
  summary: { present: 2, absent: 0, late: 0, leave: 1, half_day: 0, total: 3 },
  ...extra,
})

function api(view: object, save?: (call: ApiCall) => Response) {
  return mockApi((call) => {
    if (call.path === "/api/attendance/statuses") return ok(STATUSES)
    if (call.path === "/api/attendance/submission-status") return ok(BOARD)
    if (call.path === "/api/attendance/sections/s6a") {
      return call.method === "PUT"
        ? (save?.(call) ?? ok(roster({ register: { id: "r1" } })))
        : ok(view)
    }
    if (call.path === "/api/attendance/sections/s6a/corrections") {
      return ok([])
    }
    return undefined
  })
}

describe("TakeAttendance", () => {
  it("shows which sections are taken and opens one", async () => {
    api(roster())
    renderApp(<TakeAttendance />)

    expect(await screen.findByText("1 of 2 sections taken")).toBeTruthy()
    expect(
      screen.getByRole("button", { name: /Class 7 – A.*Taken/ })
    ).toBeTruthy()
    await userEvent.click(
      screen.getByRole("button", { name: /Class 6 – A.*Not taken yet/ })
    )
    expect(
      await screen.findByRole("heading", { name: "Class 6 – A" })
    ).toBeTruthy()
  })

  it("saves only the exceptions, set by tap or key", async () => {
    const calls = api(roster())
    renderApp(<TakeAttendance />, "?section=s6a&date=2026-12-27")

    const rina = await screen.findByRole("radiogroup", {
      name: "Status of Rina Akter",
    })
    expect(
      within(rina).getByRole("radio", { name: "Present" }).ariaChecked
    ).toBe("true")
    // A key sets the status and moves on to the next student.
    within(rina).getByRole("radio", { name: "Present" }).focus()
    await userEvent.keyboard("a")
    const rafi = screen.getByRole("radiogroup", {
      name: "Status of Rafi Ahmed",
    })
    expect(document.activeElement).toBe(
      within(rafi).getByRole("radio", { name: "Present" })
    )
    await userEvent.click(within(rafi).getByRole("radio", { name: "Late" }))
    const counts = screen.getByRole("status", { name: "Count so far" })
    expect(counts.textContent).toContain("Absent 1")
    expect(counts.textContent).toContain("Late 1")

    await userEvent.click(
      screen.getByRole("button", { name: "Save attendance" })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    const put = calls.writes()[0]
    expect(put.method).toBe("PUT")
    expect(put.query.get("date")).toBe("2026-12-27")
    expect(put.headers.get("Idempotency-Key")).toBeTruthy()
    expect(put.body).toEqual({
      records: [
        { enrollmentId: "e1", status: "absent" },
        { enrollmentId: "e2", status: "late" },
      ],
    })
  })

  it("asks why when a saved status changes", async () => {
    const taken = roster({
      register: {
        id: "r1",
        takenBy: "u1",
        submittedAt: "2026-12-27T03:10:00.000Z",
        updatedAt: "2026-12-27T03:10:00.000Z",
      },
      students: [
        student("e1", "Rina Akter", "1", { recorded: true }),
        student("e2", "Rafi Ahmed", "2", { recorded: true }),
      ],
    })
    let first = true
    const calls = api(taken, () => {
      // The server insists too, in case the list was out of date.
      if (first) {
        first = false
        return fail(400, "CORRECTION_REASON_REQUIRED")
      }
      return ok(taken)
    })
    renderApp(<TakeAttendance />, "?section=s6a&date=2026-12-27")

    const save = await screen.findByRole("button", { name: "Save changes" })
    expect((save as HTMLButtonElement).disabled).toBe(true)
    await userEvent.click(
      within(
        screen.getByRole("radiogroup", { name: "Status of Rina Akter" })
      ).getByRole("radio", { name: "Absent" })
    )
    await userEvent.click(save)

    const dialog = await screen.findByRole("alertdialog")
    expect(dialog.textContent).toContain("1 student's saved status changes.")
    await userEvent.type(
      within(dialog).getByLabelText("Reason"),
      "Came after the roll call"
    )
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Save changes" })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toEqual({
      records: [{ enrollmentId: "e1", status: "absent" }],
      reason: "Came after the roll call",
    })
  })

  it("says why a day is closed and offers no save", async () => {
    api(roster({ dayOff: { reason: "holiday", name: "Victory Day" } }))
    renderApp(<TakeAttendance />, "?section=s6a&date=2026-12-16")

    expect(
      await screen.findByText("Holiday: Victory Day. No attendance is taken.")
    ).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Save/ })).toBeNull()
    expect(
      within(
        screen.getByRole("radiogroup", { name: "Status of Rina Akter" })
      ).getByRole("radio", { name: "Absent" })
    ).toHaveProperty("disabled", true)
  })
})
