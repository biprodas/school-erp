import { z } from "zod/mini"

import type { NumberingSettingsDto } from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"

/**
 * The numbers a school's pattern decides, in the order the page lists
 * them. `roll` is left out: rolls are typed or carried over, so its
 * pattern decides nothing.
 */
export const NUMBERS = [
  "studentId",
  "employeeId",
  "receipt",
  "invoice",
  "voucher",
  "certificate",
] as const
export type NumberKey = (typeof NUMBERS)[number] & keyof NumberingSettingsDto

/** What a pattern can hold, as the page's buttons add it. */
export const TOKENS = ["{YYYY}", "{YY}", "{MM}", "{CLASS}", "{SEQ:4}"] as const
export type Token = (typeof TOKENS)[number]

/** Only a student belongs to a class when their number is given. */
export const tokensFor = (key: NumberKey) =>
  TOKENS.filter((token) => token !== "{CLASS}" || key === "studentId")

/** These count from 1 again whenever the rest of the number changes. */
export const restarts = (key: NumberKey, pattern: string) =>
  key !== "employeeId" &&
  key !== "certificate" &&
  /\{(?:YYYY|YY|MM|CLASS)\}/.test(pattern)

const TOKEN = /\{(YYYY|YY|MM|CLASS|SEQ(?::(\d{1,2}))?)\}/g

/**
 * How a number reads, as the backend's `formatNumber` writes it: today's
 * year and month (`today` is `YYYY-MM-DD`), class 06, number 42.
 */
export function exampleNumber(pattern: string, today: string): string {
  return pattern.replace(TOKEN, (_, token: string, width?: string) => {
    if (token === "YYYY") return today.slice(0, 4)
    if (token === "YY") return today.slice(2, 4)
    if (token === "MM") return today.slice(5, 7)
    if (token === "CLASS") return "06"
    return "42".padStart(Number(width ?? 0), "0")
  })
}

/** What is wrong with a pattern (`IsNumberingPattern`), or null. */
export function patternProblem(
  pattern: string,
  key: NumberKey
): FieldMessage | null {
  const text = pattern.trim()
  if (!text) return "required"
  if (text.length > 40) return "tooLong"
  const sequences = [...text.matchAll(TOKEN)].filter(([, token]) =>
    token.startsWith("SEQ")
  )
  if (
    /[{}]/.test(text.replace(TOKEN, "")) ||
    (key !== "studentId" && text.includes("{CLASS}"))
  ) {
    return "patternPart"
  }
  return sequences.length === 1 ? null : "patternSequence"
}

export const patternSchema = (key: NumberKey) =>
  z.object({
    pattern: z.string().check(
      z.trim(),
      z.superRefine((value, ctx) => {
        const problem = patternProblem(value, key)
        if (problem) ctx.addIssue({ code: "custom", message: problem })
      })
    ),
    allowManual: z.boolean(),
  })
export type PatternForm = z.input<ReturnType<typeof patternSchema>>
