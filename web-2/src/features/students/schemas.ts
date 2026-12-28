import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

export const GENDERS = ["male", "female", "other"] as const
export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const
export const ADMISSION_TYPES = ["new", "transfer", "readmission"] as const
export const RELATIONS = [
  "father",
  "mother",
  "local_guardian",
  "brother",
  "sister",
  "other",
] as const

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
const optionalDate = z
  .string()
  .check(z.regex(/^(\d{4}-\d{2}-\d{2})?$/, message("invalidDate")))

/**
 * A guardian row: an existing guardian (found by phone) to link, or a new
 * one. The phone is checked by the server (Bangladesh numbers).
 */
const guardianSchema = z
  .object({
    guardianId: z.string(),
    name: text(120),
    phone: text(40),
    relation: z.enum(RELATIONS),
  })
  .check(
    z.refine((g) => !!g.guardianId || g.name.length > 0, {
      ...message("required"),
      path: ["name"],
    })
  )

/**
 * The admit form (`AdmitStudentDto`), in four steps: the student, their
 * class, their guardians and optional details. `primary` is the index of
 * the family's main contact.
 */
export const admitSchema = z.object({
  student: z.object({
    firstName: required(100),
    lastName: required(100),
    nameBn: text(160),
    gender: z.enum(["", ...GENDERS]),
    dob: optionalDate,
    admissionNumber: text(60),
    phone: text(40),
  }),
  enrollment: z.object({
    academicYearId: z.string().check(z.minLength(1, message("required"))),
    classId: z.string().check(z.minLength(1, message("required"))),
    sectionId: z.string().check(z.minLength(1, message("required"))),
    rollNo: text(40),
  }),
  guardians: z.array(guardianSchema).check(z.maxLength(4)),
  primary: z.number(),
  details: z.object({
    admissionDate: optionalDate,
    admissionType: z.enum(["", ...ADMISSION_TYPES]),
    religion: text(60),
    bloodGroup: z.enum(["", ...BLOOD_GROUPS]),
    birthRegNo: text(40),
    previousSchool: text(160),
    email: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || z.email().safeParse(value).success,
        message("emailInvalid")
      )
    ),
    address: z.string().check(z.trim()),
  }),
})

export type AdmitForm = z.input<typeof admitSchema>
export type GuardianRow = AdmitForm["guardians"][number]

export const emptyGuardian = (
  relation: GuardianRow["relation"]
): GuardianRow => ({ guardianId: "", name: "", phone: "", relation })

/** A new promotion draft (`POST /promotions/batches`). */
export const promotionSchema = z.object({
  fromYearId: z.string().check(z.minLength(1, message("required"))),
  toYearId: z.string().check(z.minLength(1, message("required"))),
  classId: z.string().check(z.minLength(1, message("required"))),
  rollBy: z.enum(["merit", "keep", "alphabetical"]),
  shuffleSections: z.boolean(),
})
export type PromotionForm = z.input<typeof promotionSchema>

/** A certificate to issue (`POST /students/:id/certificates`). */
export const certificateSchema = z.object({
  studentId: z.string().check(z.minLength(1, message("required"))),
  type: z.enum(["tc", "testimonial", "character", "study"]),
  conduct: text(120),
  leavingReason: text(300),
  remarks: text(500),
})
export type CertificateForm = z.input<typeof certificateSchema>
