import { describe, expect, it } from "vitest"

import { moneyInput, parseMoney, parsePercent, percentInput } from "./money"

describe("parseMoney", () => {
  it("reads taka as poisha", () => {
    expect(parseMoney("1250")).toBe(125000)
    expect(parseMoney("1,250.5")).toBe(125050)
    expect(parseMoney("৳ ১২,৫০০.৭৫")).toBe(1250075)
    expect(parseMoney("0")).toBe(0)
  })

  it("refuses what isn't an amount", () => {
    for (const text of ["", "abc", "-5", "1.234", "1.2.3", "12a"]) {
      expect(parseMoney(text)).toBeNull()
    }
  })

  it("round-trips through the input value", () => {
    expect(moneyInput(125050)).toBe("1250.50")
    expect(moneyInput(5000)).toBe("50")
    expect(moneyInput(5)).toBe("0.05")
    expect(moneyInput(null)).toBe("")
    expect(parseMoney(moneyInput(125050))).toBe(125050)
  })
})

describe("parsePercent", () => {
  it("reads a percentage as basis points", () => {
    expect(parsePercent("10")).toBe(1000)
    expect(parsePercent("12.5")).toBe(1250)
    expect(parsePercent("১০০")).toBe(10000)
    expect(parsePercent("100.01")).toBeNull()
    expect(parsePercent("")).toBeNull()
    expect(percentInput(1250)).toBe("12.5")
  })
})
