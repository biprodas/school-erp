import { describe, expect, it } from "vitest"

import { addMonths, holidayOn, monthWeeks, weekdaysFrom } from "./month-grid"

describe("month grid", () => {
  it("starts weeks on the school's first day", () => {
    expect(weekdaysFrom("monday")[0]).toBe("monday")
    expect(weekdaysFrom(undefined)[0]).toBe("saturday")
    // 1 October 2026 is a Thursday.
    const saturday = monthWeeks("2026-10", "saturday")
    expect(saturday[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      "2026-10-01",
      "2026-10-02",
    ])
    expect(saturday.at(-1)).toEqual(["2026-10-31", ...Array(6).fill(null)])
    expect(monthWeeks("2026-10", "thursday")[0]![0]).toBe("2026-10-01")
  })

  it("knows month lengths and year ends", () => {
    expect(monthWeeks("2028-02", "sunday").flat().filter(Boolean)).toHaveLength(
      29
    )
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(addMonths("2026-12", 1)).toBe("2027-01")
  })

  it("finds the holiday of a day, both ends included", () => {
    const eid = {
      name: "Eid",
      nameBn: null,
      dateFrom: "2026-03-20",
      dateTo: "2026-03-22",
    }
    expect(holidayOn([eid], "2026-03-22")).toBe(eid)
    expect(holidayOn([eid], "2026-03-23")).toBeUndefined()
  })
})
