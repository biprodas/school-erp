import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

const DATE = /^\d{4}-\d{2}-\d{2}$/
const date = z
  .string()
  .check(
    z.minLength(1, message("required")),
    z.regex(DATE, message("invalidDate"))
  )
const optionalDate = z
  .string()
  .check(z.regex(/^(\d{4}-\d{2}-\d{2})?$/, message("invalidDate")))
const text = (max: number) =>
  z.string().check(z.trim(), z.maxLength(max, message("tooLong")))
const required = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** The last day can't come before the first (empty: one day). */
const ends = <T extends { to: string; from: string }>(v: T) =>
  v.to === "" || v.to >= v.from

/**
 * A leave request entered for a guardian: the student's current
 * enrollment (looked up from the student), the days and the reason.
 */
export const leaveSchema = z
  .object({
    studentId: z.string().check(z.minLength(1, message("required"))),
    enrollmentId: z.string(),
    fromDate: date,
    toDate: optionalDate,
    reason: required(1000),
  })
  .check(
    // A student with no class this session can't take leave.
    z.refine((v) => v.studentId === "" || v.enrollmentId !== "", {
      ...message("invalidChoice"),
      path: ["studentId"],
    }),
    z.refine((v) => ends({ from: v.fromDate, to: v.toDate }), {
      ...message("endBeforeStart"),
      path: ["toDate"],
    })
  )
export type LeaveForm = z.input<typeof leaveSchema>

/** A family's own request (the portal): the child is already chosen. */
export const portalLeaveSchema = z
  .object({ fromDate: date, toDate: optionalDate, reason: required(1000) })
  .check(
    z.refine((v) => ends({ from: v.fromDate, to: v.toDate }), {
      ...message("endBeforeStart"),
      path: ["toDate"],
    })
  )

export const HOLIDAY_TYPES = ["public", "school", "religious"] as const

/** A holiday: one day or a range, for the school or some classes. */
export const holidaySchema = z
  .object({
    name: required(120),
    nameBn: text(120),
    type: z.enum(HOLIDAY_TYPES),
    dateFrom: date,
    dateTo: optionalDate,
    /** Empty: the whole school. */
    classIds: z.array(z.string()),
  })
  .check(
    z.refine((v) => ends({ from: v.dateFrom, to: v.dateTo }), {
      ...message("endBeforeStart"),
      path: ["dateTo"],
    })
  )
export type HolidayForm = z.input<typeof holidaySchema>
