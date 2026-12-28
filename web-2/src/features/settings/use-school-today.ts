"use client"

import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { todayIn } from "~/lib/format"

import { displaySettingsQuery } from "./api"

/** The school's today, for date inputs' defaults and limits. */
export function useSchoolToday() {
  const display = useQuery(displaySettingsQuery())
  const [today] = useState(() => todayIn(display.data?.locale.timeZone))
  return today
}
