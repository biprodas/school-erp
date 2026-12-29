import { describe, expect, it } from "vitest"

import {
  decimalValue,
  scaleItems,
  scaleSchema,
  type ScaleForm,
} from "./schemas"

const band = (letter: string, minPercent: string, isFail = false) => ({
  letter,
  minPercent,
  point: "1",
  isFail,
})
const issues = (bands: ScaleForm["bands"]) => {
  const result = scaleSchema.safeParse({ bands })
  return result.success
    ? []
    : result.error.issues.map((i) => [i.path.join("."), i.message])
}

describe("grade scales", () => {
  it("ends each grade just below the next, whatever order they are in", () => {
    const items = scaleItems({
      bands: [band("F", "0", true), band("A+", "80"), band("C", "33")],
    })
    expect(items.map((i) => [i.letter, i.minPercent, i.maxPercent])).toEqual([
      ["A+", 80, 100],
      ["C", 33, 79],
      ["F", 0, 32],
    ])
  })

  it("leaves no gap when grades start at fractions", () => {
    const items = scaleItems({
      bands: [band("P", "32.5"), band("F", "0", true)],
    })
    expect(items[1].maxPercent).toBe(32.49)
  })

  it("refuses scales that don't cover the marks once each", () => {
    expect(issues([band("P", "33"), band("F", "0", true)])).toEqual([])
    expect(issues([band("P", "50"), band("F", "10", true)])).toEqual([
      ["bands.1.minPercent", "gradeFromZero"],
    ])
    expect(
      issues([band("A", "50"), band("A", "50"), band("F", "0", true)])
    ).toEqual([
      ["bands.1.letter", "gradeRepeated"],
      ["bands.1.minPercent", "gradeStartRepeated"],
    ])
    expect(issues([band("E", "33", true), band("F", "0", true)])).toEqual([
      ["bands.0.isFail", "gradeNeedsPass"],
    ])
    expect(
      issues([band("A", "80"), band("X", "50", true), band("C", "0")])
    ).toEqual([["bands.1.isFail", "failAbovePass"]])
  })

  it("reads Bangla digits, and at most two decimals", () => {
    expect(decimalValue("৩.৫")).toBe(3.5)
    expect(decimalValue("3.555")).toBeNull()
    expect(decimalValue("")).toBeNull()
  })
})
