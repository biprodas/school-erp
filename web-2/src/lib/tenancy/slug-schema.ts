import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"

import { isReservedSlug, isValidSlug } from "./slugs"

const message = (key: FieldMessage) => ({ error: key })

/** A school address (slug), checked the way the backend does. */
export const slugSchema = z.string(message("slugRequired")).check(
  z.trim(),
  z.toLowerCase(),
  z.minLength(1, message("slugRequired")),
  z.refine(isValidSlug, message("slugInvalid")),
  z.refine((value) => !isReservedSlug(value), message("slugReserved"))
)
