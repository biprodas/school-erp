import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

/** `YYYY-MM-DD`, as `<input type="date">` gives it and `@IsDateOnly` takes. */
const date = z
  .string()
  .check(
    z.minLength(1, message("required")),
    z.regex(/^\d{4}-\d{2}-\d{2}$/, message("invalidDate"))
  )

/**
 * A session as the form edits it. The rules match `CreateAcademicYearDto`
 * (backend/src/modules/academic-years/dto): a name of at most 80
 * characters, a code of at most 40, required dates with the end after the
 * start. Overlap with another session is checked by the backend.
 */
export const sessionSchema = z
  .object({
    name: z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(80, message("tooLong"))
      ),
    code: z.string().check(z.trim(), z.maxLength(40, message("tooLong"))),
    startDate: date,
    endDate: date,
    description: z.string().check(z.trim()),
    isActive: z.boolean(),
    isCurrent: z.boolean(),
  })
  .check(
    z.refine((s) => !s.startDate || !s.endDate || s.endDate > s.startDate, {
      ...message("endBeforeStart"),
      path: ["endDate"],
    })
  )

export type SessionForm = z.input<typeof sessionSchema>

/**
 * Copying another session's structure into this one (`RolloverDto`):
 * at least one of sections, curriculum and teachers.
 */
export const rolloverSchema = z
  .object({
    fromYearId: z.string().check(z.minLength(1, message("required"))),
    sections: z.boolean(),
    curriculum: z.boolean(),
    teachers: z.boolean(),
    merge: z.boolean(),
  })
  .check(
    z.refine((r) => r.sections || r.curriculum || r.teachers, {
      ...message("chooseOne"),
      path: ["sections"],
    })
  )

export type RolloverForm = z.input<typeof rolloverSchema>

/** Digits only, or empty for none (`<input inputMode="numeric">`). */
const wholeNumber = z
  .string()
  .check(z.trim(), z.regex(/^\d*$/, message("invalidNumber")))

/**
 * A class (`CreateClassDto`): a name of at most 120 characters, a code of
 * at most 40, and an optional level that orders the classes.
 */
export const classSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(120, message("tooLong"))
    ),
  code: z.string().check(z.trim(), z.maxLength(40, message("tooLong"))),
  level: wholeNumber,
  description: z.string().check(z.trim()),
  isActive: z.boolean(),
})

export type ClassForm = z.input<typeof classSchema>

/**
 * A section of a class in one session (`CreateSectionDto`): a name of at
 * most 60 characters, optional shift, room and capacity.
 */
export const sectionSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(60, message("tooLong"))
    ),
  shiftId: z.string(),
  roomId: z.string(),
  capacity: wholeNumber,
  isActive: z.boolean(),
})

export type SectionForm = z.input<typeof sectionSchema>

/** `""` → undefined, `"12"` → 12: optional numbers typed into text fields. */
export const optionalNumber = (value: string) =>
  value === "" ? undefined : Number(value)

export const SUBJECT_TYPES = ["theory", "practical", "lab", "activity"] as const

/**
 * A subject (`CreateSubjectDto`): a name of at most 120 characters, a
 * code of at most 40, its kind, and optional credits.
 */
export const subjectSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(120, message("tooLong"))
    ),
  code: z.string().check(z.trim(), z.maxLength(40, message("tooLong"))),
  type: z.enum(SUBJECT_TYPES),
  credit: wholeNumber,
  description: z.string().check(z.trim()),
  isActive: z.boolean(),
})

export type SubjectForm = z.input<typeof subjectSchema>
