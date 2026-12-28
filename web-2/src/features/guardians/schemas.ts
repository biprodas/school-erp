import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

const message = (key: FieldMessage) => ({ error: key })

const text = (max: number) =>
  z.string().check(z.trim(), z.maxLength(max, message("tooLong")))

/**
 * A guardian's details (`PATCH /guardians/:id`). Income is typed in taka
 * and sent in poisha; the NID only by staff who may read it.
 */
export const guardianSchema = z
  .object({
    name: z
      .string()
      .check(
        z.trim(),
        z.minLength(1, message("required")),
        z.maxLength(160, message("tooLong"))
      ),
    nameBn: text(160),
    phone: text(40),
    email: z.string().check(
      z.trim(),
      z.refine(
        (value) => value === "" || z.email().safeParse(value).success,
        message("emailInvalid")
      )
    ),
    occupation: text(120),
    income: z
      .string()
      .check(
        z.trim(),
        z.regex(/^(\d+(\.\d{1,2})?)?$/, message("invalidNumber"))
      ),
    address: z.string().check(z.trim()),
    nid: z
      .string()
      .check(
        z.trim(),
        z.regex(/^(\d{10}|\d{13}|\d{17})?$/, message("nidInvalid"))
      ),
  })
  .check(
    // Their portal sign-in and how the school reaches them.
    z.refine((g) => g.phone !== "" || g.email !== "", {
      ...message("phoneOrEmail"),
      path: ["phone"],
    })
  )
export type GuardianForm = z.input<typeof guardianSchema>
