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
export const wholeNumber = z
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

export const CLASS_SUBJECT_TYPES = [
  "compulsory",
  "optional",
  "fourth",
  "elective",
] as const

export const COMPONENTS = ["cq", "mcq", "practical", "written", "oral"] as const

const toNumber = (value: string) => (value === "" ? null : Number(value))

/** A mark: digits, at least 1. */
const fullMark = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, message("required")),
    z.regex(/^[1-9]\d*$/, message("invalidNumber"))
  )

/** One assessed part: its kind, full marks and pass marks no higher. */
export const markPart = z
  .object({
    component: z.enum(COMPONENTS),
    fullMarks: fullMark,
    passMarks: wholeNumber,
  })
  .check(
    z.refine(
      (c) =>
        c.passMarks === "" ||
        c.fullMarks === "" ||
        Number(c.passMarks) <= Number(c.fullMarks),
      { ...message("passAboveFull"), path: ["passMarks"] }
    )
  )

export type MarkPartForm = z.input<typeof markPart>

/** What a marks scheme gets wrong: a part twice, or a pass above the total. */
export function markSchemeIssues(
  parts: MarkPartForm[],
  total: number | null,
  passMarks: string
): { message: FieldMessage; path: (string | number)[] }[] {
  const issues: { message: FieldMessage; path: (string | number)[] }[] = []
  const seen = new Set<string>()
  parts.forEach((part, index) => {
    if (seen.has(part.component)) {
      issues.push({
        message: "partRepeated",
        path: ["components", index, "component"],
      })
    }
    seen.add(part.component)
  })
  const pass = toNumber(passMarks)
  if (pass !== null && total !== null && pass > total) {
    issues.push({ message: "passAboveFull", path: ["passMarks"] })
  }
  return issues
}

/** The parts' full marks together. */
export const partsTotal = (parts: Pick<MarkPartForm, "fullMarks">[]) =>
  parts.reduce((n, c) => n + (toNumber(c.fullMarks) ?? 0), 0)

/**
 * A subject in a class's curriculum for a session (`CreateClassSubjectDto`
 * and its parts). Parts are CQ, MCQ, practical, written or oral, each once,
 * with full marks of at least 1 and pass marks no higher; the subject's
 * total is their sum, or its own full marks when it has none.
 */
export const classSubjectSchema = z
  .object({
    subjectId: z.string().check(z.minLength(1, message("required"))),
    subjectType: z.enum(CLASS_SUBJECT_TYPES),
    subjectGroupId: z.string(),
    weeklyClasses: wholeNumber,
    fullMarks: wholeNumber,
    passMarks: wholeNumber,
    components: z.array(markPart),
  })
  .check(
    z.superRefine((value, ctx) => {
      const total = value.components.length
        ? partsTotal(value.components)
        : toNumber(value.fullMarks)
      for (const issue of markSchemeIssues(
        value.components,
        total,
        value.passMarks
      )) {
        ctx.addIssue({ code: "custom", ...issue })
      }
    })
  )

export type ClassSubjectForm = z.input<typeof classSubjectSchema>

/** The subject's total: its parts' sum, else its own full marks. */
export const totalMarks = (form: ClassSubjectForm): number | null =>
  form.components.length
    ? partsTotal(form.components)
    : toNumber(form.fullMarks)

/** `HH:mm`, as `<input type="time">` gives it. */
const time = z
  .string()
  .check(
    z.minLength(1, message("required")),
    z.regex(/^([01]\d|2[0-3]):[0-5]\d$/, message("invalid"))
  )
const optionalTime = z
  .string()
  .check(z.regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, message("invalid")))

const placeName = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** A shift (`CreateShiftDto`): a name and when it runs, ending later. */
export const shiftSchema = z
  .object({
    name: placeName(60),
    startTime: time,
    endTime: time,
    sortOrder: wholeNumber,
  })
  .check(
    z.refine((s) => !s.startTime || !s.endTime || s.endTime > s.startTime, {
      ...message("endBeforeStart"),
      path: ["endTime"],
    })
  )

export type ShiftForm = z.input<typeof shiftSchema>

export const ROOM_TYPES = [
  "classroom",
  "lab",
  "hall",
  "library",
  "office",
  "other",
] as const

/** A room (`CreateRoomDto`). */
export const roomSchema = z.object({
  name: placeName(60),
  building: z.string().check(z.trim(), z.maxLength(120, message("tooLong"))),
  capacity: wholeNumber,
  type: z.enum(ROOM_TYPES),
  isActive: z.boolean(),
})

export type RoomForm = z.input<typeof roomSchema>

/** A period of the school day (`CreatePeriodDto`); times are optional. */
export const periodSchema = z
  .object({
    name: placeName(80),
    startTime: optionalTime,
    endTime: optionalTime,
    displayOrder: wholeNumber,
    isActive: z.boolean(),
  })
  .check(
    z.refine((p) => !p.startTime || !p.endTime || p.endTime > p.startTime, {
      ...message("endBeforeStart"),
      path: ["endTime"],
    })
  )

export type PeriodForm = z.input<typeof periodSchema>

/** `08:00:00` from the API → `08:00` for a time input. */
export const hhmm = (time: string | null | undefined) =>
  time ? time.slice(0, 5) : ""

/**
 * A term of a session (`CreateTermDto`): a name of at most 80 characters
 * and its days, start to end inclusive (one day is fine).
 */
export const termSchema = z
  .object({
    name: z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(80, message("tooLong"))
      ),
    startDate: date,
    endDate: date,
    sortOrder: wholeNumber,
  })
  .check(
    z.refine((s) => !s.startDate || !s.endDate || s.endDate >= s.startDate, {
      ...message("endBeforeStart"),
      path: ["endDate"],
    })
  )

export type TermForm = z.input<typeof termSchema>
