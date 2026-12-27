import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

import { ADMISSION_TYPES, BLOOD_GROUPS, GENDERS } from "./schemas"

const message = (key: FieldMessage) => ({ error: key })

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
/** A number typed in a text box: empty, or zero or more. */
const optionalAmount = z
  .string()
  .check(z.trim(), z.regex(/^(\d+(\.\d{1,2})?)?$/, message("invalidNumber")))

export const DOCUMENT_TYPES = [
  "birth_certificate",
  "passport",
  "national_id",
  "transfer_certificate",
  "medical_certificate",
  "photo",
  "other",
] as const
export const NOTE_TYPES = [
  "general",
  "academic",
  "behavior",
  "health",
  "disciplinary",
  "counselling",
  "other",
] as const
/** Only holders of `student_notes:read_sensitive` see or write these. */
export const SENSITIVE_NOTE_TYPES = [
  "health",
  "disciplinary",
  "counselling",
] as const
export const ADDRESS_TYPES = ["present", "permanent"] as const

/** The student's own details (`PATCH /students/:id`). */
export const studentSchema = z.object({
  firstName: required(100),
  middleName: text(100),
  lastName: required(100),
  nameBn: text(160),
  gender: z.enum(["", ...GENDERS]),
  dob: optionalDate,
  religion: text(60),
  nationality: text(60),
  birthRegNo: z
    .string()
    .check(z.trim(), z.regex(/^(\d{17})?$/, message("birthRegNo"))),
  bloodGroup: z.enum(["", ...BLOOD_GROUPS]),
  previousSchool: text(200),
  email: z.string().check(
    z.trim(),
    z.refine(
      (value) => value === "" || z.email().safeParse(value).success,
      message("emailInvalid")
    )
  ),
  phone: text(40),
  address: z.string().check(z.trim()),
  admissionDate: optionalDate,
  admissionType: z.enum(["", ...ADMISSION_TYPES]),
})
export type StudentForm = z.input<typeof studentSchema>

export const documentSchema = z.object({
  documentType: z.enum(DOCUMENT_TYPES),
  title: text(160),
  issueDate: optionalDate,
  expiryDate: optionalDate,
})
export type DocumentForm = z.input<typeof documentSchema>

export const noteSchema = z.object({
  noteType: z.enum(NOTE_TYPES),
  note: required(4000),
})
export type NoteForm = z.input<typeof noteSchema>

export const contactSchema = z.object({
  name: required(160),
  relation: text(60),
  phone: required(40),
  alternatePhone: text(40),
})
export type ContactForm = z.input<typeof contactSchema>

export const addressSchema = z.object({
  addressType: z.enum(ADDRESS_TYPES),
  addressLine1: required(255),
  addressLine2: text(255),
  divisionId: z.string(),
  districtId: z.string(),
  upazilaId: z.string(),
  city: text(120),
  postalCode: text(20),
})
export type AddressForm = z.input<typeof addressSchema>

export const medicalSchema = z.object({
  heightCm: optionalAmount,
  weightKg: optionalAmount,
  allergies: z.string().check(z.trim()),
  medicalConditions: z.string().check(z.trim()),
  medications: z.string().check(z.trim()),
  vaccinations: z.string().check(z.trim()),
  disabilities: z.string().check(z.trim()),
  doctorName: text(160),
  doctorPhone: text(40),
  insuranceInfo: z.string().check(z.trim()),
})
export type MedicalForm = z.input<typeof medicalSchema>

/** Optional text: sent when filled; on edit, an emptied field is cleared. */
export const optional = (value: string, editing: boolean) =>
  value ? value : editing ? null : undefined

/** Moving the student to another section of their class (`POST …/transfer`). */
export const transferSchema = z.object({
  sectionId: z.string().check(z.minLength(1, message("required"))),
  effectiveDate: optionalDate,
  rollNo: text(40),
  reason: text(500),
  overrideCapacity: z.boolean(),
})
export type TransferForm = z.input<typeof transferSchema>

/** A subject the student chooses (optional, elective or 4th). */
export const subjectChoiceSchema = z.object({
  subjectId: z.string().check(z.minLength(1, message("required"))),
  isFourthSubject: z.boolean(),
})
export type SubjectChoiceForm = z.input<typeof subjectChoiceSchema>
