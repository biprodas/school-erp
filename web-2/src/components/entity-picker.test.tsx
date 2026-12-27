import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import en from "../../messages/en.json"
import { EntityPicker } from "./entity-picker"

interface Room {
  id: string
  name: string
  floor: string
}

const ROOMS: Room[] = [
  { id: "r1", name: "Physics Lab", floor: "Floor 1" },
  { id: "r2", name: "Library", floor: "Floor 2" },
  { id: "r3", name: "Chemistry Lab", floor: "Floor 2" },
]

function Rooms({ onChange }: { onChange: (room: Room | null) => void }) {
  const [value, setValue] = useState<Room | null>(null)
  return (
    <NextIntlClientProvider locale="en" messages={en}>
      <EntityPicker
        label="Room"
        value={value}
        onValueChange={(room) => {
          setValue(room)
          onChange(room)
        }}
        items={ROOMS}
        getId={(room) => room.id}
        getLabel={(room) => room.name}
        getDescription={(room) => room.floor}
        emptyText="No rooms"
      />
    </NextIntlClientProvider>
  )
}

describe("EntityPicker", () => {
  it("filters as people type and reports the chosen record", async () => {
    const onChange = vi.fn()
    render(<Rooms onChange={onChange} />)

    const input = screen.getByRole("combobox", { name: "Room" })
    await userEvent.type(input, "lab")
    const options = await screen.findAllByRole("option")
    expect(options.map((o) => o.textContent)).toEqual([
      "Physics LabFloor 1",
      "Chemistry LabFloor 2",
    ])

    await userEvent.click(screen.getByRole("option", { name: /Chemistry/ }))
    expect(onChange).toHaveBeenCalledWith(ROOMS[2])
    expect(input).toHaveValue("Chemistry Lab")
  })

  it("says when nothing matches", async () => {
    render(<Rooms onChange={() => {}} />)
    await userEvent.type(screen.getByRole("combobox"), "gym")
    expect(await screen.findByText("No rooms")).toBeInTheDocument()
  })
})
