import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { mockApi, ok, page, renderApp } from "~/test/api"

import { GuardianDetail } from "./guardian-detail"
import { GuardiansList } from "./guardians-list"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app/guardians/g1",
}))

const GUARDIAN = {
  id: "g1",
  name: "Karim Uddin",
  nameBn: null,
  phone: "01711000001",
  email: null,
  address: null,
  occupation: "Farmer",
  income: 1500000,
  userId: "u1",
  links: [],
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("GuardianDetail", () => {
  it("shows the guardian's children and saves an edit", async () => {
    const api = mockApi(({ method, path }) => {
      if (method !== "GET") return ok(GUARDIAN)
      if (path === "/api/guardians/g1") return ok(GUARDIAN)
      if (path === "/api/guardians/g1/students") {
        return ok([
          {
            linkId: "l1",
            relation: "father",
            isPrimary: true,
            isEmergency: false,
            student: {
              id: "s1",
              fullName: "Rina Akter",
              admissionNumber: "2026-001",
              status: "active",
              placement: {
                className: "Class 7",
                sectionName: "A",
                rollNo: "4",
              },
            },
          },
        ])
      }
      return undefined
    })
    renderApp(<GuardianDetail id="g1" />)

    expect(
      await screen.findByRole("heading", { name: "Karim Uddin" })
    ).toBeTruthy()
    const child = await screen.findByRole("link", { name: "Rina Akter" })
    expect(child.getAttribute("href")).toBe("/app/students/s1")
    expect(screen.getByText(/ID 2026-001 · Class 7 – A · Roll 4/)).toBeTruthy()

    await userEvent.click(screen.getByRole("button", { name: "Edit" }))
    const income = await screen.findByLabelText(
      "Monthly income in taka (optional)"
    )
    expect((income as HTMLInputElement).value).toBe("15000")
    await userEvent.clear(screen.getByLabelText("Occupation (optional)"))
    await userEvent.type(
      screen.getByLabelText("Email (optional)"),
      "karim@example.com"
    )
    await userEvent.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      method: "PATCH",
      path: "/api/guardians/g1",
      body: {
        name: "Karim Uddin",
        nameBn: null,
        phone: "01711000001",
        email: "karim@example.com",
        occupation: null,
        income: 1500000,
        address: null,
      },
    })
    // A school admin may write the NID: an empty one clears it.
    expect(api.writes()[0].body).toHaveProperty("nid", null)
  })
})

describe("GuardiansList", () => {
  it("links each guardian to their page", async () => {
    mockApi(({ path }) =>
      path === "/api/guardians" ? page([GUARDIAN]) : undefined
    )
    renderApp(<GuardiansList />)
    const links = await screen.findAllByRole("link", { name: "Karim Uddin" })
    for (const link of links) {
      expect(link.getAttribute("href")).toBe("/app/guardians/g1")
    }
    expect(screen.getAllByText("Has sign-in").length).toBeGreaterThan(0)
  })
})
