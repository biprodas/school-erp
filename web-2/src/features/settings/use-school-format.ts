"use client"

import { useQuery } from "@tanstack/react-query"
import { useLocale } from "next-intl"

import { displaySettingsQuery } from "~/features/settings/api"
import {
  DEFAULT_TIME_ZONE,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMonth,
  formatNumber,
  formatTimeOfDay,
  type DateFormat,
  type MoneyOptions,
  type Numerals,
} from "~/lib/format"

/**
 * `lib/format.ts` bound to the viewer and the school: Bangla digits when
 * the viewer reads Bangla, the school's time zone and date format from
 * `GET /settings/display` (hydrated by the dashboard layout).
 */
export function useSchoolFormat() {
  const locale = useLocale()
  const { data } = useQuery(displaySettingsQuery())
  const numerals: Numerals = locale === "bn" ? "bn" : "en"
  const language = locale === "bn" || locale === "hi" ? locale : "en"
  const timeZone = data?.locale.timeZone
  const dateFormat: DateFormat | undefined = data?.locale.dateFormat

  return {
    numerals,
    timeZone: timeZone ?? DEFAULT_TIME_ZONE,
    money: (minor: number, options: MoneyOptions = {}) =>
      formatMoney(minor, { numerals, ...options }),
    /** Whole taka, no `.00`: for tiles. */
    moneyShort: (minor: number) =>
      formatMoney(minor, { numerals, trimZeroFraction: true }),
    number: (value: number) => formatNumber(value, { numerals }),
    /** A year or code: digits only, no grouping. */
    plain: (value: number) =>
      formatNumber(value, { numerals, grouping: "none" }),
    /** Always two decimals, e.g. a GPA: `5.00`. */
    fixed: (value: number) => formatNumber(value.toFixed(2), { numerals }),
    percent: (value: number) => `${formatNumber(value, { numerals })}%`,
    /** `08:00:00` → `08:00`. */
    time: (value: string) => formatTimeOfDay(value, { numerals }),
    /** `D MMM YYYY` for headings and lists (month names read better). */
    date: (value: string) =>
      formatDate(value, { timeZone, format: "D MMM YYYY", numerals, language }),
    /** `2026-12` → `December 2026`. */
    month: (value: string) => formatMonth(value, { numerals, language }),
    dateTime: (value: string) =>
      formatDateTime(value, {
        timeZone,
        format: dateFormat,
        numerals,
        language,
      }),
  }
}
