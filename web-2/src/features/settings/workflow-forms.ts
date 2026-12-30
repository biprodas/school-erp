import { z } from "zod/mini"

import {
  AttendanceSettingsDtoMode,
  ReportCardSettingsDtoLanguage,
  ResultsSettingsDtoTieBreakersItem,
} from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"

import type { SchoolSettings } from "./api"

const message = (key: FieldMessage) => ({ error: key })

/** A whole number from `min` to `max`, as typed. */
const whole = (min: number, max: number) =>
  z.string().check(
    z.trim(),
    z.refine(
      (v) => /^\d+$/.test(v) && +v >= min && +v <= max,
      message("invalidNumber")
    )
  )

// --- Portal ---------------------------------------------------------------

/** No students, those of a class level and above, or of chosen classes. */
export const STUDENT_ACCESS = ["none", "level", "classes"] as const

export const portalSchema = z
  .object({
    access: z.enum(STUDENT_ACCESS),
    minLevel: whole(0, 20),
    classIds: z.array(z.string()),
  })
  .check(
    z.refine((v) => v.access !== "classes" || v.classIds.length > 0, {
      path: ["classIds"],
      error: "chooseOne" satisfies FieldMessage,
    })
  )
export type PortalForm = z.input<typeof portalSchema>

export const portalValues = (p: SchoolSettings["portal"]): PortalForm => ({
  access: !p.studentAccounts
    ? "none"
    : p.studentClassIds.length
      ? "classes"
      : "level",
  minLevel: String(p.studentMinLevel),
  classIds: p.studentClassIds,
})

/** The chosen classes are kept while no student has an account. */
export const portalPatch = (v: PortalForm) => ({
  studentAccounts: v.access !== "none",
  studentMinLevel: Number(v.minLevel),
  studentClassIds: v.access === "level" ? [] : v.classIds,
})

// --- Attendance -----------------------------------------------------------

export const attendanceSchema = z.object({
  mode: z.enum(AttendanceSettingsDtoMode),
  lockAfterDays: whole(0, 365),
})
export type AttendanceForm = z.input<typeof attendanceSchema>

// --- Results --------------------------------------------------------------

export const TIE_BREAKERS = Object.values(ResultsSettingsDtoTieBreakersItem)
export const MAX_SIGNATURES = 4

export const resultsSchema = z.object({
  verifyStep: z.boolean(),
  tieBreakers: z.array(z.enum(ResultsSettingsDtoTieBreakersItem)),
  language: z.enum(ReportCardSettingsDtoLanguage),
  showPosition: z.boolean(),
  showAttendance: z.boolean(),
  showRemarks: z.boolean(),
  signatures: z.array(
    z.object({
      label: z
        .string()
        .check(
          z.trim(),
          z.minLength(1, message("required")),
          z.maxLength(40, message("tooLong"))
        ),
      /** Whose uploaded signature prints above it; empty: signed by hand. */
      signer: z.enum(["", "principal", "exam_controller"]),
    })
  ),
})
export type ResultsForm = z.input<typeof resultsSchema>

export function resultsValues(r: SchoolSettings["results"]): ResultsForm {
  const { signatures, signatureSigners, ...card } = r.reportCard
  return {
    verifyStep: r.verifyStep,
    tieBreakers: r.tieBreakers,
    language: card.language,
    showPosition: card.showPosition,
    showAttendance: card.showAttendance,
    showRemarks: card.showRemarks,
    signatures: signatures.map((label, i) => ({
      label,
      signer: signatureSigners[i] ?? "",
    })),
  }
}

export const resultsPatch = ({
  verifyStep,
  tieBreakers,
  signatures,
  ...card
}: ResultsForm) => ({
  verifyStep,
  tieBreakers,
  reportCard: {
    ...card,
    signatures: signatures.map((s) => s.label),
    signatureSigners: signatures.map((s) => s.signer || null),
  },
})

// --- Notifications --------------------------------------------------------

/** `absent` is left out until something sends it (Phase 1b), as is SMS. */
export const EVENTS = [
  "noticePublished",
  "resultPublished",
  "feeDue",
  "paymentReceived",
] as const
export const CHANNELS = ["inApp", "email"] as const

const channels = z.object({ inApp: z.boolean(), email: z.boolean() })
export const notificationsSchema = z.object({
  noticePublished: channels,
  resultPublished: channels,
  feeDue: channels,
  paymentReceived: channels,
})
export type NotificationsForm = z.input<typeof notificationsSchema>

export const notificationsValues = (
  n: SchoolSettings["notifications"]
): NotificationsForm => {
  const of = (event: (typeof EVENTS)[number]) => ({
    inApp: n.events[event].inApp,
    email: n.events[event].email,
  })
  return {
    noticePublished: of("noticePublished"),
    resultPublished: of("resultPublished"),
    feeDue: of("feeDue"),
    paymentReceived: of("paymentReceived"),
  }
}

// --- Security -------------------------------------------------------------

/** Minutes offered as the idle limit: half an hour to 30 days. */
export const IDLE_MINUTES = [30, 60, 240, 480, 1440, 10080, 43200] as const

export const securitySchema = z.object({ idle: z.string() })

/** The offered limits, with a saved one of another length kept. */
export const idleChoices = (saved: number | null): number[] =>
  [...new Set([...IDLE_MINUTES, ...(saved ? [saved] : [])])].sort(
    (a, b) => a - b
  )

/** 480 → 8 hours, in the largest unit that divides it. */
export function idleUnit(minutes: number): {
  unit: "days" | "hours" | "minutes"
  count: number
} {
  if (minutes % 1440 === 0) return { unit: "days", count: minutes / 1440 }
  if (minutes % 60 === 0) return { unit: "hours", count: minutes / 60 }
  return { unit: "minutes", count: minutes }
}
