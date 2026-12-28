import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { mockApi, ok, page, renderApp } from "~/test/api"

import { Certificates } from "./certificates"
import { SectionPrints } from "./section-prints"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

const CERTIFICATE = {
  id: "c1",
  studentId: "s1",
  serial: "TC-2026-0001",
  type: "tc",
  status: "valid",
  issuedAt: "2026-12-01T04:00:00.000Z",
  revokeReason: null,
  data: { studentName: "Rina Akter", admissionNumber: "2026-001" },
}

describe("Certificates", () => {
  it("revokes a certificate with a reason", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/certificates" && method === "GET") {
        return page([CERTIFICATE])
      }
      if (method === "POST") return ok({ ...CERTIFICATE, status: "revoked" })
      return undefined
    })
    renderApp(<Certificates />)

    const [revoke] = await screen.findAllByRole("button", {
      name: "Revoke TC-2026-0001",
    })
    await userEvent.click(revoke)
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.type(within(dialog).getByLabelText("Reason"), "Wrong date")
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Revoke" })
    )

    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/certificates/c1/revoke",
      body: { reason: "Wrong date" },
    })
  })
})

describe("SectionPrints", () => {
  it("prints a section's guardian and student slips", async () => {
    const api = mockApi(({ method, path }) => {
      if (method === "POST") return ok({ id: "j1" }, undefined, 202)
      if (path === "/api/jobs/j1") return ok({ id: "j1", status: "running" })
      return undefined
    })
    renderApp(<SectionPrints />, "?session=y1&class=c7&section=s7a")

    await userEvent.selectOptions(
      await screen.findByLabelText("Slips for"),
      "all"
    )
    await userEvent.click(
      screen.getByRole("button", { name: "Make sign-in slips" })
    )
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/sections/s7a/credential-slips",
      body: { audience: "all", includeEmailAccounts: false },
    })
    expect(await screen.findByText(/Making sign-in slips/)).toBeTruthy()
  })
})
