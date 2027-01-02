"use client"

import { useLocale } from "next-intl"

import {
  dateOptionsFor,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  type MoneyOptions,
} from "~/lib/format"

/**
 * `lib/format.ts` for the console: the viewer's language and digits, and
 * Dhaka time, as there is no school whose settings could say otherwise.
 */
export function useConsoleFormat() {
  const options = dateOptionsFor(useLocale())
  const { numerals } = options
  return {
    number: (value: number) => formatNumber(value, { numerals }),
    money: (minor: number, money: MoneyOptions = {}) =>
      formatMoney(minor, { numerals, trimZeroFraction: true, ...money }),
    date: (value: string | Date) =>
      formatDate(value, { ...options, format: "D MMM YYYY" }),
    dateTime: (value: string) =>
      formatDateTime(value, { ...options, format: "D MMM YYYY" }),
  }
}
