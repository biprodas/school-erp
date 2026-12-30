import { z } from "zod/mini"

import {
  LocaleSettingsDtoDateFormat,
  LocaleSettingsDtoLanguage,
  LocaleSettingsDtoNumerals,
  LocaleSettingsDtoWeekStart,
} from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"

/** Days in the order the backend lists them (the Bangladeshi week). */
export const WEEKDAYS = Object.values(LocaleSettingsDtoWeekStart)

/** `UpdateLocaleSettingsDto`, less the currency (always taka for now). */
export const localeSchema = z.object({
  language: z.enum(LocaleSettingsDtoLanguage),
  dateFormat: z.enum(LocaleSettingsDtoDateFormat),
  numerals: z.enum(LocaleSettingsDtoNumerals),
  timeZone: z.string(),
  weekStart: z.enum(LocaleSettingsDtoWeekStart),
  weekendDays: z
    .array(z.enum(LocaleSettingsDtoWeekStart))
    .check(z.maxLength(3, { error: "weekendTooLong" satisfies FieldMessage })),
})
export type LocaleForm = z.input<typeof localeSchema>

/** Every time zone the browser knows, with the saved one always there. */
export function timeZones(saved: string): string[] {
  const all = Intl.supportedValuesOf("timeZone")
  return all.includes(saved) ? all : [saved, ...all]
}
