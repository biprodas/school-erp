import { describe, expect, it } from "vitest"

import type { FeeStatementDto } from "~/api/generated/model"

import { allocate, openLines } from "./allocate"

const line = (id: string, outstanding: number, extra = {}) => ({
  id,
  period: "2026-11",
  description: id,
  cancelled: false,
  outstanding,
  ...extra,
})

const statement = {
  invoices: [
    {
      id: "dec",
      number: "INV-2",
      dueDate: "2026-12-10",
      status: "open",
      lines: [line("tuition-dec", 150000)],
    },
    {
      id: "nov",
      number: "INV-1",
      dueDate: "2026-11-10",
      status: "partially_paid",
      lines: [line("tuition-nov", 50000), line("exam-nov", 0)],
    },
    {
      id: "old",
      number: "INV-0",
      dueDate: "2026-10-10",
      status: "cancelled",
      lines: [line("x", 99)],
    },
  ],
} as unknown as FeeStatementDto

describe("openLines", () => {
  it("keeps live lines with something owed, oldest due first", () => {
    expect(openLines(statement).map((l) => l.lineId)).toEqual([
      "tuition-nov",
      "tuition-dec",
    ])
  })
})

describe("allocate", () => {
  const lines = openLines(statement)

  it("settles the oldest line first, then the next", () => {
    expect([...allocate(120000, lines)!]).toEqual([
      ["tuition-nov", 50000],
      ["tuition-dec", 70000],
    ])
    expect([...allocate(20000, lines)!]).toEqual([["tuition-nov", 20000]])
    expect(allocate(0, lines)!.size).toBe(0)
  })

  it("refuses more than is owed", () => {
    expect(allocate(200000, lines)!.size).toBe(2)
    expect(allocate(200001, lines)).toBeNull()
  })
})
