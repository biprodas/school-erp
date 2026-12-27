import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"

import { DepartmentSheet } from "./department-sheet"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

function renderSheet(onOpenChange = vi.fn()) {
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <DepartmentSheet open onOpenChange={onOpenChange} department={null} />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
  return onOpenChange
}

const nameField = () => screen.getByLabelText("Name")
const save = () =>
  userEvent.click(screen.getByRole("button", { name: "Add department" }))

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("DepartmentSheet", () => {
  it("checks the form before sending it", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    renderSheet()

    await save()
    expect(await screen.findByText("Fill this in")).toBeInTheDocument()
    expect(nameField()).toHaveAttribute("aria-invalid", "true")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows the backend's field errors under their fields", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          json(
            {
              success: false,
              statusCode: 400,
              message: ["name must be shorter than or equal to 120 characters"],
              code: "VALIDATION_FAILED",
              fields: [
                { path: "name", constraints: ["maxLength"], messages: [] },
              ],
            },
            400
          )
        )
      )
    )
    renderSheet()

    await userEvent.type(nameField(), "Science")
    await save()
    expect(await screen.findByText("This is too long")).toBeInTheDocument()
    expect(nameField()).toHaveAttribute("aria-invalid", "true")
    const alerts = screen.getAllByRole("alert").map((a) => a.textContent)
    expect(alerts).toContain("Some fields need fixing.")
  })

  it("saves, trims and closes", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        json({ success: true, data: { id: "d1", name: "Science" } }, 201)
      )
    )
    vi.stubGlobal("fetch", fetchMock)
    const onOpenChange = renderSheet()

    await userEvent.type(nameField(), "  Science ")
    await save()
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe("/api/departments")
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Science",
      isActive: true,
    })
  })

  it("asks before closing with unsaved changes", async () => {
    vi.stubGlobal("fetch", vi.fn())
    const onOpenChange = renderSheet()

    await userEvent.type(nameField(), "Sci")
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog).toHaveTextContent("Discard your changes?")
    expect(onOpenChange).not.toHaveBeenCalled()

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Discard" })
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
