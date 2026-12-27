import { describe, expect, it } from "vitest"

import { toCsv } from "./csv"

describe("toCsv", () => {
  it("quotes cells that need it and leaves the rest", () => {
    expect(
      toCsv([
        ["Name", "Class", "%"],
        ['Rina "Mou" Akter', "Class 6, A", 82.5],
        ["রিনা", null, undefined],
      ])
    ).toBe('Name,Class,%\r\n"Rina ""Mou"" Akter","Class 6, A",82.5\r\nরিনা,,')
  })
})
