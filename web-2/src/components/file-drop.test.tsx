import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it, vi } from "vitest"

import en from "../../messages/en.json"

import { FileDrop } from "./file-drop"
import { StatusBadge } from "./status-badge"

const MB = 1024 * 1024
const file = (name: string, type: string, size = 1000) =>
  new File([new Uint8Array(size)], name, { type })

function renderDrop(onFile = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <FileDrop purpose="student_photo" label="Add a photo" onFile={onFile} />
    </NextIntlClientProvider>
  )
  return onFile
}

// `applyAccept: false`: let the wrong file through the picker's filter,
// as dropping one would.
const user = () => userEvent.setup({ applyAccept: false })

describe("FileDrop", () => {
  it("says what it accepts and passes a good file on", async () => {
    const onFile = renderDrop()
    expect(screen.getByText("PNG, JPG, WebP, up to 2 MB")).toBeInTheDocument()

    const photo = file("me.png", "image/png")
    await user().upload(screen.getByLabelText(/Add a photo/), photo)
    expect(onFile).toHaveBeenCalledWith(photo)
  })

  it("refuses the wrong type and a file too large", async () => {
    const onFile = renderDrop()
    const input = screen.getByLabelText(/Add a photo/)

    await user().upload(input, file("cv.pdf", "application/pdf"))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a PNG, JPG, WebP file."
    )
    await user().upload(input, file("big.jpg", "image/jpeg", 3 * MB))
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a file of at most 2 MB."
    )
    expect(onFile).not.toHaveBeenCalled()
  })
})

describe("StatusBadge", () => {
  it("names the state", () => {
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <StatusBadge status="published" />
      </NextIntlClientProvider>
    )
    expect(screen.getByText("Published")).toBeInTheDocument()
  })
})
