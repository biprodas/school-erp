import { z } from "zod/mini"

import {
  markPart,
  markSchemeIssues,
  partsTotal,
  wholeNumber,
} from "~/features/academics/schemas"
import type { FieldMessage } from "~/lib/forms/form-state"
import { parsePercent } from "~/lib/money"

const message = (key: FieldMessage) => ({ error: key })

const optionalDate = z
  .string()
  .check(z.regex(/^(\d{4}-\d{2}-\d{2})?$/, message("invalidDate")))

/** Percent, 0 to 100 with at most two decimals ("30", "33.33", "৩০"). */
const weight = z.string().check(
  z.trim(),
  z.minLength(1, message("required")),
  z.refine((text) => text === "" || parsePercent(text) !== null, {
    ...message("invalidNumber"),
  })
)

/** A typed weight as the API's number: `"33.33"` → 33.33. */
export const weightValue = (text: string) => (parsePercent(text) ?? 0) / 100

const name = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** An exam of a session (`CreateExamDto`); its dates are optional. */
export const examSchema = z
  .object({
    name: name(120),
    examTypeId: z.string(),
    termId: z.string(),
    weight,
    startDate: optionalDate,
    endDate: optionalDate,
  })
  .check(
    z.refine((e) => !e.startDate || !e.endDate || e.endDate >= e.startDate, {
      ...message("endBeforeStart"),
      path: ["endDate"],
    })
  )

export type ExamForm = z.input<typeof examSchema>

/** A kind of exam (`CreateExamTypeDto`). */
export const examTypeSchema = z.object({ name: name(80), weight })

export type ExamTypeForm = z.input<typeof examTypeSchema>

/**
 * One exam's marks scheme for a subject (`UpdateExamSubjectDto`): at least
 * one part, and a pass mark on the total no higher than their sum.
 */
export const examSubjectSchema = z
  .object({
    passMarks: wholeNumber,
    components: z.array(markPart).check(z.minLength(1, message("required"))),
  })
  .check(
    z.superRefine((value, ctx) => {
      for (const issue of markSchemeIssues(
        value.components,
        partsTotal(value.components),
        value.passMarks
      )) {
        ctx.addIssue({ code: "custom", ...issue })
      }
    })
  )

export type ExamSubjectForm = z.input<typeof examSubjectSchema>
