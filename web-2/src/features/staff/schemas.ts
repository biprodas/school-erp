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
