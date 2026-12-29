import { z } from "zod/mini"

import type {
  GradeBandDto,
  GradeBandViewDto,
  GradingRulesDto,
  GradingRulesViewDto,
  GradingTemplateDtoKind as GradingKind,
} from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"
import { latinDigits } from "~/lib/money"

const message = (key: FieldMessage) => ({ error: key })

/** Typed number with at most two decimals ("3.5", "৮০"), or null. */
export function decimalValue(text: string): number | null {
  const plain = latinDigits(text).trim()
  return /^\d{1,4}(\.\d{1,2})?$/.test(plain) ? Number(plain) : null
}

const isUpTo = (text: string, max: number) => {
  const value = decimalValue(text)
  return value !== null && value <= max
}

const decimal = (max: number) =>
  z.string().check(
    z.trim(),
    z.minLength(1, message("required")),
    z.refine((text) => text === "" || isUpTo(text, max), {
      ...message("invalidNumber"),
    })
  )

const requiredText = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** The API's limits (`GradeBandDto`, `ReplaceScaleDto`). */
export const MAX_BANDS = 20
export const MIN_BANDS = 2
export const MAX_DIVISIONS = 10
const MAX_POINT = 99

/**
 * A grade scale (`ReplaceScaleDto`) as people think of it: each grade
 * starts at a percentage and runs up to the next one, so only the start is
 * asked for. The grades must start at 0%, each once, and a failing grade
 * can't sit above a passing one.
 */
export const scaleSchema = z
  .object({
    bands: z.array(
      z.object({
        letter: requiredText(24),
        minPercent: decimal(100),
        point: decimal(MAX_POINT),
        isFail: z.boolean(),
      })
    ),
  })
  .check(
    z.superRefine(({ bands }, ctx) => {
      const issue = (
        index: number,
        field: "letter" | "minPercent" | "isFail",
        key: FieldMessage
      ) =>
        ctx.addIssue({
          code: "custom",
          path: ["bands", index, field],
          message: key,
        })
      const mins = bands.map((b) => decimalValue(b.minPercent))
      const letters = bands.map((b) => b.letter.trim())
      bands.forEach((band, i) => {
        if (letters[i] && letters.indexOf(letters[i]) < i) {
          issue(i, "letter", "gradeRepeated")
        }
        if (mins[i] !== null && mins.indexOf(mins[i]) < i) {
          issue(i, "minPercent", "gradeStartRepeated")
        }
      })
      if (mins.some((m) => m === null)) return
      const starts = mins as number[]
      const lowest = starts.indexOf(Math.min(...starts))
      if (starts[lowest] !== 0) issue(lowest, "minPercent", "gradeFromZero")
      const passing = starts.filter((_, i) => !bands[i].isFail)
      if (!passing.length) {
        issue(0, "isFail", "gradeNeedsPass")
        return
      }
      const passMark = Math.min(...passing)
      bands.forEach((band, i) => {
        if (band.isFail && starts[i] > passMark) {
          issue(i, "isFail", "failAbovePass")
        }
      })
    })
  )

export type ScaleForm = z.input<typeof scaleSchema>

export const scaleValues = (bands: GradeBandViewDto[]): ScaleForm => ({
  bands: [...bands]
    .sort((a, b) => b.minPercent - a.minPercent)
    .map((b) => ({
      letter: b.letter,
      minPercent: String(b.minPercent),
      point: String(b.point),
      isFail: b.isFail,
    })),
})

/**
 * The form's grades as the API takes them, top first. A grade ends just
 * below the next one: 1 below on a scale of whole percentages (70–79,
 * 80–100), 0.01 below otherwise.
 */
export function scaleItems({ bands }: ScaleForm): GradeBandDto[] {
  const rows = bands
    .map((b) => ({
      letter: b.letter.trim(),
      minPercent: decimalValue(b.minPercent) ?? 0,
      point: decimalValue(b.point) ?? 0,
      isFail: b.isFail,
    }))
    .sort((a, b) => b.minPercent - a.minPercent)
  const step = rows.every((r) => Number.isInteger(r.minPercent)) ? 1 : 0.01
  return rows.map((row, i) => ({
    ...row,
    maxPercent:
      i === 0 ? 100 : Math.round((rows[i - 1].minPercent - step) * 100) / 100,
  }))
}

/**
 * A system's name and rules (`UpdateGradingSystemDto`). Amounts are only
 * checked when their switch is on; a percentage system needs a division.
 */
export const rulesSchema = z
  .object({
    kind: z.enum(["gpa", "letter", "percentage"]),
    name: requiredText(80),
    markRounding: z.enum(["none", "up", "nearest"]),
    gpaRounding: z.enum(["round", "truncate"]),
    componentPass: z.boolean(),
    failedSubjectFailsResult: z.boolean(),
    failGrade: requiredText(24),
    fourthSubject: z.boolean(),
    fourthThreshold: z.string(),
    capGpa: z.boolean(),
    gpaCap: z.string(),
    grace: z.boolean(),
    gracePerSubject: z.string(),
    graceTotal: z.string(),
    divisions: z.array(
      z.object({ name: requiredText(40), minPercent: decimal(100) })
    ),
  })
  .check(
    z.superRefine((r, ctx) => {
      const amount = (
        on: boolean,
        field: "fourthThreshold" | "gpaCap" | "gracePerSubject" | "graceTotal",
        max: number
      ) => {
        if (!on || isUpTo(r[field], max)) return
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: r[field].trim() ? "invalidNumber" : "required",
        })
      }
      amount(
        r.fourthSubject && r.kind !== "percentage",
        "fourthThreshold",
        MAX_POINT
      )
      amount(r.capGpa && r.kind === "gpa", "gpaCap", MAX_POINT)
      amount(r.grace, "gracePerSubject", 100)
      amount(r.grace, "graceTotal", 1000)
    })
  )

export type RulesForm = z.input<typeof rulesSchema>

export const rulesValues = (system: {
  name: string
  kind: GradingKind
  rules: GradingRulesViewDto
}): RulesForm => {
  const { rules } = system
  return {
    kind: system.kind,
    name: system.name,
    markRounding: rules.markRounding,
    gpaRounding: rules.gpaRounding,
    componentPass: rules.componentPass,
    failedSubjectFailsResult: rules.failedSubjectFailsResult,
    failGrade: rules.failGrade,
    fourthSubject: rules.fourthSubject.enabled,
    fourthThreshold: String(rules.fourthSubject.threshold),
    capGpa: rules.gpaCap !== null,
    gpaCap: rules.gpaCap === null ? "" : String(rules.gpaCap),
    grace: rules.grace !== null,
    gracePerSubject: rules.grace ? String(rules.grace.perSubject) : "",
    graceTotal: rules.grace ? String(rules.grace.total) : "",
    divisions: rules.divisions.map((d) => ({
      name: d.name,
      minPercent: String(d.minPercent),
    })),
  }
}

/** The form as the API's rules; what the kind doesn't use is left as it is. */
export const rulesBody = (r: RulesForm): GradingRulesDto => ({
  markRounding: r.markRounding,
  componentPass: r.componentPass,
  failedSubjectFailsResult: r.failedSubjectFailsResult,
  failGrade: r.failGrade,
  fourthSubject: {
    enabled: r.fourthSubject,
    threshold: decimalValue(r.fourthThreshold) ?? 0,
  },
  grace: r.grace
    ? {
        perSubject: decimalValue(r.gracePerSubject) ?? 0,
        total: decimalValue(r.graceTotal) ?? 0,
      }
    : null,
  ...(r.kind !== "percentage" && { gpaRounding: r.gpaRounding }),
  ...(r.kind === "gpa" && {
    gpaCap: r.capGpa ? decimalValue(r.gpaCap) : null,
  }),
  ...(r.kind === "percentage" && {
    divisions: r.divisions.map((d) => ({
      name: d.name,
      minPercent: decimalValue(d.minPercent) ?? 0,
    })),
  }),
})

/** Adding a system from a template (`CreateFromTemplateDto`). */
export const addSystemSchema = z.object({
  template: z.string().check(z.minLength(1, message("chooseOne"))),
  name: requiredText(80),
})

export type AddSystemForm = z.input<typeof addSystemSchema>
