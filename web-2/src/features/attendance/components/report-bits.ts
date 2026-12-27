"use client"

import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { displaySettingsQuery } from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { todayIn } from "~/lib/format"

/** "82.5%", or a dash when there were no days to count. */
export function usePercent() {
  const f = useSchoolFormat()
  return (value: number | null) => (value === null ? "–" : f.percent(value))
}

/** The school's today, for date inputs' defaults and limits. */
export function useSchoolToday() {
  const display = useQuery(displaySettingsQuery())
  const [today] = useState(() => todayIn(display.data?.locale.timeZone))
  return today
}
