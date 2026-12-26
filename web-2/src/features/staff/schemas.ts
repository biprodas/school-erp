import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

/**
 * A department as the form edits it. The rules match `CreateDepartmentDto`
 * (backend/src/modules/departments/dto): a name of at most 120 characters,
 * a code of at most 40.
 */
export const departmentSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(120, message("tooLong"))
    ),
  code: z.string().check(z.trim(), z.maxLength(40, message("tooLong"))),
  description: z.string().check(z.trim()),
  isActive: z.boolean(),
})

export type DepartmentForm = z.input<typeof departmentSchema>

/**
 * A designation (`CreateDesignationDto`): a title of at most 120
 * characters and the staff role an invite gives by default.
 */
export const designationSchema = z.object({
  title: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(120, message("tooLong"))
    ),
  description: z.string().check(z.trim()),
  defaultRoleId: z.string(),
  isActive: z.boolean(),
})

export type DesignationForm = z.input<typeof designationSchema>

export const EMPLOYEE_STATUSES = [
  "active",
  "on_leave",
  "inactive",
  "terminated",
] as const
export const EMPLOYMENT_TYPES = ["permanent", "contract", "part_time"] as const
export const GENDERS = ["male", "female", "other"] as const

const optionalDate = z
  .string()
  .check(z.regex(/^(\d{4}-\d{2}-\d{2})?$/, message("invalidDate")))
const requiredName = z
  .string()
  .check(
    z.trim(),
    z.minLength(1, message("required")),
    z.maxLength(120, message("tooLong"))
  )

/**
 * A staff member (`CreateEmployeeDto`). The number is generated when left
 * empty; the phone is checked by the server (Bangladesh numbers).
 */
export const employeeSchema = z.object({
  firstName: requiredName,
  lastName: requiredName,
  nameBn: z.string().check(z.trim(), z.maxLength(160, message("tooLong"))),
  employeeNumber: z
    .string()
    .check(z.trim(), z.maxLength(60, message("tooLong"))),
  email: z.string().check(
    z.trim(),
    z.refine(
      (value) => value === "" || z.email().safeParse(value).success,
      message("emailInvalid")
    )
  ),
  phone: z.string().check(z.trim()),
  nid: z
    .string()
    .check(
      z.trim(),
      z.regex(/^(\d{10}|\d{13}|\d{17})?$/, message("nidInvalid"))
    ),
  gender: z.enum(["", ...GENDERS]),
  dob: optionalDate,
  joiningDate: optionalDate,
  qualification: z
    .string()
    .check(z.trim(), z.maxLength(255, message("tooLong"))),
  address: z.string().check(z.trim()),
  status: z.enum(EMPLOYEE_STATUSES),
  employmentType: z.enum(["", ...EMPLOYMENT_TYPES]),
  departmentId: z.string(),
  designationId: z.string(),
})

export type EmployeeForm = z.input<typeof employeeSchema>
