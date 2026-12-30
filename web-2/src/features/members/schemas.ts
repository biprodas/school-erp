import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"
import { normalizePhone } from "~/lib/phone"

const message = (key: FieldMessage) => ({ error: key })

/** An invite (`InviteUserDto`): a name, and an email or a phone number. */
export const inviteSchema = z
  .object({
    name: z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(160, message("tooLong"))
      ),
    email: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || z.email().safeParse(value).success,
        message("emailInvalid")
      )
    ),
    phone: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || normalizePhone(value) !== null,
        message("phoneInvalid")
      )
    ),
    roleIds: z.array(z.string()).check(z.minLength(1, message("chooseOne"))),
  })
  .check(
    z.refine((v) => v.email !== "" || v.phone !== "", {
      ...message("phoneOrEmail"),
      path: ["email"],
    })
  )
export type InviteForm = z.input<typeof inviteSchema>

/** Every role a member holds; none leaves them with nothing to open. */
export const rolesSchema = z.object({ roleIds: z.array(z.string()) })
export type RolesForm = z.input<typeof rolesSchema>
