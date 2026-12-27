"use client"

import { useSchoolFormat } from "~/features/settings/use-school-format"

/** "82.5%", or a dash when there were no days to count. */
export function usePercent() {
  const f = useSchoolFormat()
  return (value: number | null) => (value === null ? "–" : f.percent(value))
}
