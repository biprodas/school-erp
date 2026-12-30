"use client"

import { useTranslations } from "next-intl"

import { useSchoolFormat } from "./use-school-format"
import { idleUnit } from "./workflow-forms"

/** The idle limit in words: `480` → "After 8 hours", null → "Never". */
export function useIdleText() {
  const t = useTranslations("settings.security")
  const f = useSchoolFormat()
  return (minutes: number | null) => {
    if (!minutes) return t("never")
    const { unit, count } = idleUnit(minutes)
    return t(`after.${unit}`, { count, shown: f.number(count) })
  }
}
