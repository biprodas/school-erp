import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { toApiError } from "~/lib/api/errors"
import { mockApi, ok, renderApp } from "~/test/api"

import { PortalSlipButton } from "../portal-slip"
import { StatusSheet } from "./status-sheet"

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("StatusSheet", () => {
  it("offers only the allowed moves and asks why a student leaves", async () => {
    const api = mockApi(({ method }) =>
      method === "POST" ? ok({ id: "s1", status: "transferred" }) : undefined
    )
    renderApp(
      <StatusSheet
        open
        onOpenChange={() => {}}
        studentId="s1"
        name="Rina"
        status="suspended"
        className="Class 7"
      />
    )

    const select = await screen.findByLabelText("New status")
    expect(
      within(select)
        .getAllByRole("option")
        .map((o) => o.textContent)
    ).toEqual([
      "Choose a status",
      "Active again (re-admit)",
      "Transferred",
      "Left",
      "Dropped out",
    ])

    await userEvent.selectOptions(select, "transferred")
    expect(screen.getByText(/ends their place in Class 7/)).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Change status" }))
    // A reason is needed to leave.
    expect(await screen.findByText("Fill this in")).toBeTruthy()
    expect(api.writes()).toEqual([])

    await userEvent.type(screen.getByLabelText("Reason"), "Family moved")
    await userEvent.click(screen.getByRole("button", { name: "Change status" }))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({
      path: "/api/students/s1/status",
      body: { status: "transferred", reason: "Family moved" },
    })
  })
})

describe("PortalSlipButton", () => {
  it("asks first, then shows the sign-in and one-time password", async () => {
    mockApi(() => undefined)
    const issue = vi.fn().mockResolvedValue({
      signInWith: "+8801711000001",
      temporaryPassword: "ab12cd34ef",
    })
    renderApp(<PortalSlipButton name="Rina" issue={issue} />)

    await userEvent.click(screen.getByRole("button", { name: "Sign-in slip" }))
    expect(issue).not.toHaveBeenCalled()
    await userEvent.click(
      await screen.findByRole("button", { name: "Make slip" })
    )

    expect(await screen.findByText("ab12cd34ef")).toBeTruthy()
    expect(screen.getByText("+8801711000001")).toBeTruthy()
    expect(issue).toHaveBeenCalledTimes(1)
  })

  it("explains when the person already chose a password", async () => {
    mockApi(() => undefined)
    const issue = () =>
      Promise.reject(
        toApiError(409, { code: "PASSWORD_ALREADY_SET", message: "Set" })
      )
    renderApp(<PortalSlipButton name="Rina" issue={issue} />)

    await userEvent.click(screen.getByRole("button", { name: "Sign-in slip" }))
    await userEvent.click(
      await screen.findByRole("button", { name: "Make slip" })
    )
    expect(
      await screen.findByText(/Rina already chose their own password/)
    ).toBeTruthy()
  })
})
