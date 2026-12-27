"use client"

import { useLocale } from "next-intl"

import { CountsAs, type AttendanceStatusDto } from "~/api/generated/model"
import { useAttendanceStatusFindAll } from "~/api/generated/tenant-attendance"

/** The checked colour of a status button, by what it counts as. */
export const COUNTS_AS_TONE: Record<CountsAs, string> = {
  [CountsAs.present]:
    "aria-checked:bg-emerald-700 aria-checked:text-white aria-checked:border-emerald-700",
  [CountsAs.absent]:
    "aria-checked:bg-red-700 aria-checked:text-white aria-checked:border-red-700",
  [CountsAs.late]:
    "aria-checked:bg-amber-700 aria-checked:text-white aria-checked:border-amber-700",
  [CountsAs.leave]:
    "aria-checked:bg-sky-700 aria-checked:text-white aria-checked:border-sky-700",
  [CountsAs.half_day]:
    "aria-checked:bg-violet-700 aria-checked:text-white aria-checked:border-violet-700",
}

export const COUNTS_AS_ORDER = Object.values(CountsAs)

/**
 * The school's attendance statuses (the five system ones plus its own):
 * the active ones in order, a lookup by code, labels in the viewer's
 * language, and the key that sets each one (a one-letter symbol: `P`,
 * `A`, `L`, `H`).
 */
export function useAttendanceStatuses() {
  const bn = useLocale() === "bn"
  const query = useAttendanceStatusFindAll()
  const all: AttendanceStatusDto[] = query.data ?? []
  const byCode = new Map(all.map((s) => [s.code, s]))
  const active = all
    .filter((s) => s.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
  const label = (code: string) => {
    const status = byCode.get(code)
    if (!status) return code
    return bn && status.labelBn ? status.labelBn : status.labelEn
  }
  const keys = new Map<string, string>()
  for (const s of active) {
    if (s.symbol.length === 1) keys.set(s.symbol.toLowerCase(), s.code)
  }
  return { query, active, byCode, label, keys }
}
