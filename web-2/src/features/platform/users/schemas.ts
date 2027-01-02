import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

import { STAFF_ROLES } from "../access/permissions"

const message = (key: FieldMessage) => ({ error: key })

export const addStaffSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(160, message("tooLong"))
    ),
  email: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("emailRequired")),
      z.email(message("emailInvalid"))
    ),
  platformRole: z.enum(STAFF_ROLES),
})
export type AddStaffForm = z.input<typeof addStaffSchema>

export const roleSchema = z.object({ platformRole: z.enum(STAFF_ROLES) })
export type RoleForm = z.input<typeof roleSchema>
