"use client"

import { useTranslations } from "next-intl"

import type { Exam } from "~/api/generated/model"
import { useSchoolFormat } from "~/features/settings/use-school-format"

/** An exam's days in words; null when none are set. */
export function useExamDates() {
  const t = useTranslations("exams.list")
  const f = useSchoolFormat()
  return ({ startDate, endDate }: Pick<Exam, "startDate" | "endDate">) => {
    if (startDate && endDate) {
      return startDate === endDate
        ? f.date(startDate)
        : t("dateRange", { from: f.date(startDate), to: f.date(endDate) })
    }
    if (startDate) return t("from", { date: f.date(startDate) })
    if (endDate) return t("until", { date: f.date(endDate) })
    return null
  }
}
