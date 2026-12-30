import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../messages/en.json"

import {
  resetUnsavedChanges,
  useLeaveGuard,
  useUnsavedChanges,
} from "./unsaved-changes"
import { UnsavedChangesDialog } from "./unsaved-changes-dialog"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

/** A form with or without changes, and a link the shell would render. */
function Page({ dirty }: { dirty: boolean }) {
  useUnsavedChanges(dirty)
  const guard = useLeaveGuard()
  const navigate = vi.fn()
  return (
    <NextIntlClientProvider locale="en" messages={en}>
      <button
        onClick={() => {
          const event = { prevented: false, preventDefault() {} }
          event.preventDefault = () => (event.prevented = true)
          guard(event, "/app/staff")
          if (!event.prevented) navigate()
          document.body.dataset.navigated = String(!event.prevented)
        }}
      >
        Staff
      </button>
      <UnsavedChangesDialog />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  resetUnsavedChanges()
  push.mockReset()
  delete document.body.dataset.navigated
})

describe("unsaved changes", () => {
  it("lets links through when nothing is unsaved", async () => {
    render(<Page dirty={false} />)
    await userEvent.click(screen.getByRole("button", { name: "Staff" }))
    expect(document.body.dataset.navigated).toBe("true")
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("holds a link back and asks, then leaves on request", async () => {
    render(<Page dirty />)
    await userEvent.click(screen.getByRole("button", { name: "Staff" }))
    expect(document.body.dataset.navigated).toBe("false")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "Leave without saving?"
    )

    await userEvent.click(screen.getByRole("button", { name: "Leave" }))
    expect(push).toHaveBeenCalledWith("/app/staff")
  })

  it("stays on request", async () => {
    render(<Page dirty />)
    await userEvent.click(screen.getByRole("button", { name: "Staff" }))
    await userEvent.click(await screen.findByRole("button", { name: "Stay" }))
    expect(push).not.toHaveBeenCalled()
  })

  it("asks the browser before unloading the page", () => {
    render(<Page dirty />)
    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})
