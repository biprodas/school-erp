import { describe, expect, it } from "vitest"

import {
  cellText,
  parseCell,
  pastedBlock,
  pendingEntries,
  settleDrafts,
} from "./mark-cells"

const mark = (value: number | null, over: object = {}) => ({
  ok: true,
  cell: { value, absent: false, exempt: false, ...over },
})

describe("mark cells", () => {
  it("reads marks, absent, exempt and empty", () => {
    expect(parseCell("65", 70)).toEqual(mark(65))
    expect(parseCell(" 12.5 ", 70)).toEqual(mark(12.5))
    expect(parseCell("৬৫", 70)).toEqual(mark(65))
    expect(parseCell("0", 70)).toEqual(mark(0))
    expect(parseCell("7.", 70)).toEqual(mark(7))
    expect(parseCell("ab", 70)).toEqual(mark(null, { absent: true }))
    expect(parseCell("A", 70)).toEqual(mark(null, { absent: true }))
    expect(parseCell("EX", 70)).toEqual(mark(null, { exempt: true }))
    expect(parseCell("", 70)).toEqual(mark(null))
  })

  it("refuses more than full marks, and what isn't a mark", () => {
    expect(parseCell("70.5", 70)).toEqual({ ok: false, problem: "range" })
    for (const text of ["-1", "6O", "1.234", "e", "1e1"]) {
      expect(parseCell(text, 70)).toEqual({ ok: false, problem: "format" })
    }
  })

  it("shows a saved cell as it would be typed", () => {
    expect(cellText(undefined)).toBe("")
    expect(cellText({ value: 0, absent: false, exempt: false })).toBe("0")
    expect(cellText({ value: null, absent: true, exempt: false })).toBe("AB")
    expect(cellText({ value: null, absent: false, exempt: true })).toBe("EX")
  })

  it("sends valid unsaved drafts and counts the others", () => {
    const parts = [{ id: "cq", fullMarks: 70 }]
    const { entries, sent, invalid } = pendingEntries(
      {
        "s1:cq": { text: "60", saved: false },
        "s2:cq": { text: "99", saved: false },
        "s3:cq": { text: "a", saved: true },
      },
      parts
    )
    expect(entries).toEqual([
      {
        enrollmentId: "s1",
        componentId: "cq",
        value: 60,
        absent: false,
        exempt: false,
      },
    ])
    expect(sent).toEqual({ "s1:cq": "60" })
    expect(invalid).toBe(1)
  })

  it("keeps what was typed again during a save", () => {
    const drafts = {
      same: { text: "60", saved: false },
      again: { text: "61", saved: false },
      word: { text: "a", saved: false },
    }
    const shown = (key: string) => (key === "word" ? "AB" : "60")
    expect(
      settleDrafts(drafts, { same: "60", again: "6", word: "a" }, shown)
    ).toEqual({
      again: { text: "61", saved: false },
      word: { text: "a", saved: true },
    })
  })

  it("splits a block copied from a spreadsheet", () => {
    expect(pastedBlock("60\t25\r\n50\tAB\r\n")).toEqual([
      ["60", "25"],
      ["50", "AB"],
    ])
    expect(pastedBlock("60")).toBeNull()
  })
})
