import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import type { Employee, EmployeeDetailDto } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { EmployeeSheet } from "./employee-sheet"
import { InviteSheet } from "./invite-sheet"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
const page = (data: unknown[]) =>
  json({
    success: true,
    data,
    meta: { page: 1, limit: 100, total: data.length, totalPages: 1 },
  })

const TEACHER_ROLE = {
  id: "r-teacher",
  name: "Teacher",
  permissions: ["x:read"],
}
const GUARDIAN_ROLE = {
  id: "r-guardian",
  name: "Guardian",
  permissions: ["portal:access"],
}

/** Answers reads; `write` is what a save sends and gets back. */
function mockApi(
  writeAnswer: unknown = {},
  me: { isAdmin: boolean; permissions: string[] } = {
    isAdmin: true,
    permissions: [],
  }
) {
  const fetchMock = vi.fn<
    (url: string, init?: RequestInit) => Promise<Response>
  >((url, init) => {
    const { pathname } = new URL(url, "http://school.test")
    if (init?.method && init.method !== "GET") {
      return Promise.resolve(json({ success: true, data: writeAnswer }))
    }
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        json({
          success: true,
          data: { ...me, plan: { modules: [] } },
        })
      )
    }
    if (pathname === "/api/roles") {
      return Promise.resolve(
        json({ success: true, data: [TEACHER_ROLE, GUARDIAN_ROLE] })
      )
    }
    if (pathname === "/api/designations") {
      return Promise.resolve(
        page([
          { id: "d1", title: "Assistant Teacher", isActive: true },
          { id: "d2", title: "Old title", isActive: false },
        ])
      )
    }
    if (pathname === "/api/departments") {
      return Promise.resolve(
        page([{ id: "dep1", name: "Science", isActive: true }])
      )
    }
    return Promise.resolve(page([]))
  })
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => !!init?.method && init.method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { write }
}

function renderWith(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("EmployeeSheet", () => {
  it("adds staff with only what was filled in", async () => {
    const { write } = mockApi({ id: "e-new" })
    const onCreated = vi.fn()
    renderWith(
      <EmployeeSheet
        open
        onOpenChange={vi.fn()}
        employee={null}
        onCreated={onCreated}
      />
    )

    await userEvent.type(screen.getByLabelText("First name"), "Nasrin")
    await userEvent.type(screen.getByLabelText("Last name"), "Akter")
    await screen.findByRole("option", { name: "Assistant Teacher" })
    // A designation switched off isn't offered for new staff.
    expect(screen.queryByRole("option", { name: "Old title" })).toBeNull()
    await userEvent.selectOptions(screen.getByLabelText("Designation"), "d1")
    await userEvent.type(
      screen.getByLabelText("Phone (optional)"),
      "01711000000"
    )
    await userEvent.click(screen.getByRole("button", { name: "Add staff" }))

    await waitFor(() => expect(onCreated).toHaveBeenCalled())
    const [url, init] = write()!
    expect(url).toBe("/api/employees")
    expect(JSON.parse(init.body as string)).toEqual({
      firstName: "Nasrin",
      lastName: "Akter",
      status: "active",
      phone: "01711000000",
      designationId: "d1",
    })
  })

  it("clears a field emptied on edit, and checks the NID's length", async () => {
    const { write } = mockApi()
    const onOpenChange = vi.fn()
    const employee = {
      id: "e1",
      firstName: "Nasrin",
      lastName: "Akter",
      fullName: "Nasrin Akter",
      employeeNumber: "EMP-1",
      email: "nasrin@school.test",
      phone: null,
      status: "active",
      designationId: "d2",
    } as unknown as Employee
    renderWith(
      <EmployeeSheet open onOpenChange={onOpenChange} employee={employee} />
    )

    // Its own designation stays on offer although it is switched off.
    expect(
      await screen.findByRole("option", { name: "Old title" })
    ).toBeInTheDocument()
    // And shows as chosen once the list arrives (not the first option).
    expect(screen.getByLabelText("Designation")).toHaveValue("d2")
    await userEvent.type(screen.getByLabelText("NID (optional)"), "12345")
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))
    expect(
      await screen.findByText("An NID has 10, 13 or 17 digits")
    ).toBeInTheDocument()
    expect(write()).toBeUndefined()

    await userEvent.clear(screen.getByLabelText("NID (optional)"))
    await userEvent.clear(screen.getByLabelText("Email (optional)"))
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = write()!
    expect(url).toBe("/api/employees/e1")
    expect(JSON.parse(init.body as string)).toMatchObject({
      email: null,
      nid: null,
      designationId: "d2",
    })
  })
})

describe("EmployeeSheet without employees:read_sensitive", () => {
  it("hides the NID and never sends it, so saving can't clear it", async () => {
    const { write } = mockApi(
      {},
      { isAdmin: false, permissions: ["employees:read", "employees:update"] }
    )
    const onOpenChange = vi.fn()
    const employee = {
      id: "e1",
      firstName: "Nasrin",
      lastName: "Akter",
      fullName: "Nasrin Akter",
      employeeNumber: "EMP-1",
      status: "active",
    } as unknown as Employee
    renderWith(
      <EmployeeSheet open onOpenChange={onOpenChange} employee={employee} />
    )

    await screen.findByRole("option", { name: "Assistant Teacher" })
    expect(screen.queryByLabelText("NID (optional)")).toBeNull()
    await userEvent.type(
      screen.getByLabelText("Qualification (optional)"),
      "MSc"
    )
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [, init] = write()!
    const body = JSON.parse(init.body as string)
    expect(body).not.toHaveProperty("nid")
    expect(body.qualification).toBe("MSc")
  })
})

describe("InviteSheet", () => {
  const phoneOnly = {
    id: "e1",
    fullName: "Karim Mia",
    email: null,
    phone: "01711000000",
    userId: null,
    designation: {
      id: "d1",
      title: "Assistant Teacher",
      defaultRoleId: "r-teacher",
      defaultRole: TEACHER_ROLE,
    },
  } as unknown as EmployeeDetailDto

  it("offers staff roles, defaults to the designation's, and shows the slip once", async () => {
    const { write } = mockApi({
      userId: "u1",
      delivery: "slip",
      temporaryPassword: "K7-PQ2-ZX",
    })
    renderWith(<InviteSheet open onOpenChange={vi.fn()} employee={phoneOnly} />)

    expect(
      screen.getByText(/a sign-in slip with a one-time password/)
    ).toBeInTheDocument()
    await screen.findByRole("option", { name: "Teacher" })
    expect(screen.queryByRole("option", { name: "Guardian" })).toBeNull()
    await waitFor(() =>
      expect(screen.getByLabelText("Role")).toHaveValue("r-teacher")
    )
    await userEvent.click(screen.getByRole("button", { name: "Invite" }))

    expect(await screen.findByText("K7-PQ2-ZX")).toBeInTheDocument()
    const [url, init] = write()!
    expect(url).toBe("/api/employees/e1/invite")
    expect(JSON.parse(init.body as string)).toEqual({ roleIds: ["r-teacher"] })
  })
})
