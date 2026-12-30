import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

export const SCOPES = ["school", "assigned"] as const

/** A role's name, description and reach (`CreateRoleDto`). */
export const roleSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.minLength(2, message("tooShort")),
      z.maxLength(64, message("tooLong"))
    ),
  description: z.string().check(z.trim(), z.maxLength(255, message("tooLong"))),
  scope: z.enum(SCOPES),
})
export type RoleForm = z.input<typeof roleSchema>
