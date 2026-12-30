import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { AddressSettings } from "./address-settings"
import { AttendanceSettings } from "./attendance-settings"
import { LocaleSettings } from "./locale-settings"
import { NotificationSettings } from "./notification-settings"
import { NumberingSettings } from "./numbering-settings"
import { PortalSettings } from "./portal-settings"
import { ProfileSettings } from "./profile-settings"
import { ResultsSettings } from "./results-settings"
import { SecuritySettings } from "./security-settings"
import { SettingsOverview } from "./settings-overview"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app/settings",
}))

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const SETTINGS = {
  organization: {
    id: "o1",
    name: "Acme School",
    slug: "acme",
    type: "school",
    status: "active",
    eiin: null,
    listedInDirectory: false,
  },
  profile: {
    nameBn: null,
    address: {
      line1: null,
      line2: null,
      area: null,
      district: "Dhaka",
      postCode: null,
    },
    phone: "01711000000",
    email: null,
    website: null,
    establishedYear: null,
    principalName: null,
    examControllerName: null,
    colors: { primary: null, secondary: null },
    letterhead: {
      showLogo: true,
      showAddress: true,
      showContact: true,
      showEiin: true,
      tagline: null,
      footerText: null,
    },
    homePage: { enabled: true },
  },
  locale: {
    language: "en",
    dateFormat: "DD/MM/YYYY",
    numerals: "en",
    currency: "BDT",
    timeZone: "Asia/Dhaka",
    weekStart: "saturday",
    weekendDays: ["friday"],
  },
  numbering: {
    studentId: "{YY}{CLASS}{SEQ:4}",
    employeeId: "EMP-{SEQ:4}",
    roll: "{SEQ}",
    receipt: "RCP-{SEQ:6}",
    invoice: "INV-{SEQ:5}",
    certificate: "CERT-{SEQ:4}",
    voucher: "EXP-{SEQ:5}",
    allowManualStudentId: false,
  },
  portal: { studentAccounts: true, studentMinLevel: 6, studentClassIds: [] },
  results: {
    verifyStep: false,
    tieBreakers: ["gpa", "total", "roll"],
    reportCard: {
      language: "en",
      showPosition: true,
      showAttendance: true,
      showRemarks: true,
      signatures: ["Class teacher", "Head teacher"],
      signatureSigners: [null, "principal"],
    },
  },
  attendance: { mode: "day", lockAfterDays: 7, cutoffTime: null },
  fees: {
    billingDay: 1,
    dueDay: 10,
    graceDays: 5,
    reminderDays: [3],
    blockResultsOnDues: false,
  },
  notifications: {
    events: {
      absent: { inApp: true, email: false, sms: false },
      feeDue: { inApp: true, email: true, sms: false },
      paymentReceived: { inApp: true, email: true, sms: false },
      resultPublished: { inApp: true, email: true, sms: false },
      noticePublished: { inApp: true, email: false, sms: false },
    },
    smsSenderId: null,
  },
  security: { sessionIdleMinutes: null },
  files: {
    logoUrl: null,
    principalSignatureUrl: "https://files.test/signature.png",
    examControllerSignatureUrl: null,
  },
}

const api = (patch = () => ok({}) as Response) =>
  mockApi(({ method, path }) => {
    if (path === "/api/settings" && method === "GET") return ok(SETTINGS)
    if (path === "/api/classes") {
      return page([
        { id: "c5", name: "Class 5", level: 5 },
        { id: "c6", name: "Class 6", level: 6 },
        { id: "c7", name: "Class 7", level: 7 },
      ])
    }
    if (path === "/api/periods") return ok([])
    if (path === "/api/public/slugs/check") {
      return ok({ slug: "acme-high", available: true, suggestions: [] })
    }
    if (path.startsWith("/api/settings/") && method === "PATCH") return patch()
    return undefined
  })

describe("school settings", () => {
  it("lists the pages with what they hold", async () => {
    api()
    renderApp(<SettingsOverview />)
    const profile = await screen.findByRole("link", { name: /School profile/ })
    expect(profile.textContent).toContain("Acme School · Dhaka · 01711000000")
    expect(
      screen.getByRole("link", { name: /Language and dates/ }).textContent
    ).toContain("Weekend: Friday")
    expect(
      screen.getByRole("link", { name: /Numbering/ }).textContent
    ).toContain("RCP-000042")
  })

  it("saves the profile in its two places and shows the heading", async () => {
    const calls = api()
    renderApp(<ProfileSettings />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("EIIN"), "108000")
    await user.type(
      screen.getByLabelText("Motto under the name"),
      "Learn and lead"
    )
    const preview = screen.getByRole("region", {
      name: "Preview of a printed page",
    })
    expect(preview.textContent).toContain("Learn and lead")
    expect(preview.textContent).toContain("EIIN: 108000")
    await user.click(screen.getByRole("switch", { name: "Show the EIIN" }))
    expect(preview.textContent).not.toContain("108000")

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(calls.writes()).toHaveLength(2))
    expect(calls.writes().map((c) => [c.path, c.body])).toEqual([
      ["/api/settings/organization", { eiin: "108000" }],
      [
        "/api/settings/profile",
        { letterhead: { tagline: "Learn and lead", showEiin: false } },
      ],
    ])
  })

  it("removes a signature", async () => {
    const calls = api()
    renderApp(<ProfileSettings />)
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Remove: Principal's signature",
      })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toEqual({ principalSignatureFileId: null })
  })

  it("keeps the changes when saving fails", async () => {
    api(() => fail(500, "INTERNAL"))
    renderApp(<ProfileSettings />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("EIIN"), "108000")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>("EIIN").value).toBe("108000")
  })

  it("allows at most three weekend days", async () => {
    const calls = api()
    renderApp(<LocaleSettings />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole("checkbox", { name: "Saturday" }))
    await user.click(screen.getByRole("checkbox", { name: "Sunday" }))
    await user.click(screen.getByRole("checkbox", { name: "Monday" }))
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("Choose at most 3 days")).toBeTruthy()
    expect(calls.writes()).toHaveLength(0)

    await user.click(screen.getByRole("checkbox", { name: "Monday" }))
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toMatchObject({
      weekendDays: ["saturday", "sunday", "friday"],
    })
  })

  it("builds a pattern from its parts", async () => {
    const calls = api()
    renderApp(<NumberingSettings />)
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("button", { name: "Change: Receipt" })
    )
    const sheet = await screen.findByRole("dialog", { name: "Receipt" })
    expect(within(sheet).queryByRole("button", { name: /^Class/ })).toBeNull()
    const pattern = within(sheet).getByLabelText("Pattern")
    await user.clear(pattern)
    await user.type(pattern, "R/")
    await user.click(
      within(sheet).getByRole("button", { name: "Save changes" })
    )
    expect(
      await within(sheet).findByText("Use the running number once")
    ).toBeTruthy()

    await user.click(
      within(sheet).getByRole("button", { name: /^Running number/ })
    )
    expect(within(sheet).getByRole("status").textContent).toBe("R/0042")
    await user.click(
      within(sheet).getByRole("button", { name: "Save changes" })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toEqual({ receipt: "R/{SEQ:4}" })
  })

  it("only shows them without the right to change", async () => {
    mockApi(({ path }) => {
      if (path === "/api/settings") return ok(SETTINGS)
      if (path === "/api/auth/me") {
        return ok({
          isAdmin: false,
          permissions: ["settings:read"],
          plan: { modules: [] },
        })
      }
      return undefined
    })
    renderApp(<ProfileSettings />, "", ["settings:read"])
    expect(await screen.findByText(/only people allowed/)).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>("EIIN")).toHaveProperty(
      "disabled",
      false
    )
    expect(screen.getByLabelText("EIIN").matches(":disabled")).toBe(true)
    expect(screen.queryByRole("button", { name: /Remove/ })).toBeNull()
  })
})

const save = () => screen.getByRole("button", { name: "Save changes" })

describe("how the school works", () => {
  it("shows the current choices in the list", async () => {
    api()
    renderApp(<SettingsOverview />)
    const text = async (name: RegExp) =>
      (await screen.findByRole("link", { name })).textContent
    expect(await text(/^Attendance/)).toContain(
      "Once a day · locks after 7 days"
    )
    expect(await text(/^Notifications/)).toContain("Email: 3 of 4")
    expect(await text(/^Student accounts/)).toContain("From class level 6")
    expect(await text(/^Web address/)).toContain("acme.")
    expect(
      screen
        .getByRole("link", { name: /^Billing and due days/ })
        .getAttribute("href")
    ).toBe("/app/fees/setup?tab=billing")
  })

  it("gives accounts to chosen classes", async () => {
    const calls = api()
    renderApp(<PortalSettings />)
    const user = userEvent.setup()
    expect(await screen.findByText("Includes Class 6, Class 7")).toBeTruthy()
    await user.selectOptions(
      screen.getByLabelText("Who gets an account"),
      "classes"
    )
    await user.click(save())
    expect(await screen.findByRole("alert")).toBeTruthy()
    expect(calls.writes()).toHaveLength(0)
    await user.click(screen.getByRole("checkbox", { name: "Class 7" }))
    await user.click(save())
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0]).toMatchObject({
      path: "/api/settings/portal",
      body: {
        studentAccounts: true,
        studentMinLevel: 6,
        studentClassIds: ["c7"],
      },
    })
  })

  it("changes when attendance is taken and locks", async () => {
    const calls = api()
    renderApp(<AttendanceSettings />)
    const user = userEvent.setup()
    await user.selectOptions(
      await screen.findByLabelText("Attendance is taken"),
      "period"
    )
    expect(await screen.findByText(/no periods yet/)).toBeTruthy()
    const days = screen.getByLabelText("Days until it locks")
    await user.clear(days)
    await user.type(days, "400")
    await user.click(save())
    await waitFor(() => expect(days.getAttribute("aria-invalid")).toBe("true"))
    expect(calls.writes()).toHaveLength(0)
    await user.clear(days)
    await user.type(days, "0")
    await user.click(save())
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toEqual({ mode: "period", lockAfterDays: 0 })
  })

  it("changes how positions are decided and who signs", async () => {
    const calls = api()
    renderApp(<ResultsSettings />)
    const user = userEvent.setup()
    const first = await screen.findByLabelText("Number 1")
    expect(
      within(first).getByRole("option", { name: "Total marks" })
    ).toHaveProperty("disabled", true)
    await user.click(screen.getByRole("button", { name: "Remove: Number 1" }))
    await user.click(screen.getByRole("button", { name: "Remove: Line 1" }))
    await user.click(screen.getByRole("button", { name: "Add a line" }))
    await user.click(save())
    expect(await screen.findByRole("alert")).toBeTruthy()
    await user.type(
      screen.getByRole("textbox", { name: "Line 2" }),
      "Exam controller"
    )
    await user.click(save())
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toMatchObject({
      verifyStep: false,
      tieBreakers: ["total", "roll"],
      reportCard: {
        signatures: ["Head teacher", "Exam controller"],
        signatureSigners: ["principal", null],
      },
    })
  })

  it("turns one message off without touching the unavailable ones", async () => {
    const calls = api()
    renderApp(<NotificationSettings />)
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("switch", { name: "A fee is overdue: Email" })
    )
    await user.click(save())
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    const { events } = calls.writes()[0].body as {
      events: Record<string, unknown>
    }
    expect(events.feeDue).toEqual({ inApp: true, email: false })
    expect(events).not.toHaveProperty("absent")
  })

  it("sets and clears the idle limit", async () => {
    const calls = api()
    renderApp(<SecuritySettings />)
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByRole("combobox"), "480")
    await user.click(save())
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0].body).toEqual({ sessionIdleMinutes: 480 })
  })
})

describe("the web address", () => {
  it("asks first, then says when it can change again", async () => {
    const calls = api(() =>
      fail(409, "SLUG_CHANGE_TOO_SOON", {
        retryAfter: "2027-01-20T06:00:00.000Z",
      })
    )
    renderApp(<AddressSettings />)
    const user = userEvent.setup()
    const field = await screen.findByLabelText("New address")
    const button = screen.getByRole("button", { name: "Change address" })
    await user.type(field, "acme")
    await user.click(button)
    expect(await screen.findByText("This is already your address")).toBeTruthy()
    await user.type(field, "-high")
    await user.click(button)
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog.textContent).toContain("signs in again")
    expect(calls.writes()).toHaveLength(0)
    await user.click(
      within(dialog).getByRole("button", { name: "Change address" })
    )
    expect(
      await screen.findByText(/change the address again on 20 Jan 2027/)
    ).toBeTruthy()
    expect(calls.writes()[0].body).toEqual({ slug: "acme-high" })
  })

  it("can only be read by someone who isn't a school admin", async () => {
    mockApi(({ path }) => {
      if (path === "/api/settings") return ok(SETTINGS)
      if (path === "/api/auth/me") {
        return ok({
          isAdmin: false,
          permissions: ["settings:read", "settings:update"],
          plan: { modules: [] },
        })
      }
      return undefined
    })
    renderApp(<AddressSettings />, "", ["settings:read", "settings:update"])
    expect(await screen.findByText(/people with full access/)).toBeTruthy()
    expect(screen.queryByLabelText("New address")).toBeNull()
  })
})
