import type { PortalHolidayDto } from "~/api/generated/model"

export const WEEK = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

const utc = (date: string) => new Date(`${date}T00:00:00Z`)

export const weekdayOf = (date: string) => WEEK[utc(date).getUTCDay()]!

/** `2026-01` + -1 → `2025-12`. */
export function addMonths(month: string, n: number): string {
  const date = utc(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + n)
  return date.toISOString().slice(0, 7)
}

/** The seven weekdays from the school's first one (Saturday if unknown). */
export function weekdaysFrom(weekStart: string | undefined) {
  const found = WEEK.findIndex((d) => d === weekStart)
  const first = found === -1 ? 6 : found
  return [...WEEK.slice(first), ...WEEK.slice(0, first)]
}

/** A month's dates in weeks of seven; null pads the first and last week. */
export function monthWeeks(
  month: string,
  weekStart: string | undefined
): (string | null)[][] {
  const cells: (string | null)[] = Array.from(
    { length: weekdaysFrom(weekStart).indexOf(weekdayOf(`${month}-01`)) },
    () => null
  )
  const last = new Date(utc(`${addMonths(month, 1)}-01`).getTime() - 86_400_000)
  for (let d = 1; d <= last.getUTCDate(); d++) {
    cells.push(`${month}-${String(d).padStart(2, "0")}`)
  }
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, i) =>
    cells.slice(i * 7, i * 7 + 7)
  )
}

export const holidayOn = (holidays: PortalHolidayDto[], date: string) =>
  holidays.find((h) => h.dateFrom <= date && date <= h.dateTo)
