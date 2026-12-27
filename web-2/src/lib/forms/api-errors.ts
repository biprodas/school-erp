import { isApiError, NETWORK_ERROR } from "~/lib/api/errors"

import type messages from "../../../messages/en.json"
import type { FieldMessage } from "./form-state"

/** A form-level message: a key under `apiErrors` in the message catalogs. */
export type ApiErrorMessage = keyof (typeof messages)["apiErrors"]

/**
 * The backend's class-validator constraints (`fields[].constraints` of a
 * `VALIDATION_FAILED` error), as field messages. Unknown ones read
 * "invalid", so a Bangla page never shows the backend's English.
 */
const CONSTRAINTS: Record<string, FieldMessage> = {
  isDefined: "required",
  isNotEmpty: "required",
  arrayNotEmpty: "required",
  maxLength: "tooLong",
  arrayMaxSize: "tooLong",
  minLength: "tooShort",
  isEmail: "emailInvalid",
  isPhone: "phoneInvalid",
  isSlug: "slugInvalid",
  isEnum: "invalidChoice",
  isIn: "invalidChoice",
  isUUID: "invalidChoice",
  isDateOnly: "invalidDate",
  isDateString: "invalidDate",
  isISO8601: "invalidDate",
  isInt: "invalidNumber",
  isNumber: "invalidNumber",
  isPositive: "invalidNumber",
  min: "invalidNumber",
  max: "invalidNumber",
  whitelistValidation: "unexpectedField",
}

interface FieldError {
  path: string
  constraints: string[]
}

const isFieldError = (value: unknown): value is FieldError =>
  !!value &&
  typeof value === "object" &&
  typeof (value as FieldError).path === "string" &&
  Array.isArray((value as FieldError).constraints)

/**
 * The fields a `VALIDATION_FAILED` error names, each with the message for
 * its first constraint. Empty for any other error.
 */
export function serverFieldErrors(
  error: unknown
): { path: string; message: FieldMessage }[] {
  if (!isApiError(error) || error.code !== "VALIDATION_FAILED") return []
  const fields = error.details.fields
  if (!Array.isArray(fields)) return []
  return fields.filter(isFieldError).map((field) => ({
    path: field.path,
    message: CONSTRAINTS[field.constraints[0] ?? ""] ?? "invalid",
  }))
}

const CODES: Record<string, ApiErrorMessage> = {
  VALIDATION_FAILED: "validation",
  UNIQUE_VIOLATION: "alreadyExists",
  FOREIGN_KEY_VIOLATION: "inUse",
  NOT_FOUND: "notFound",
  FORBIDDEN: "forbidden",
  MODULE_NOT_IN_PLAN: "notInPlan",
  PLAN_LIMIT_REACHED: "planLimit",
  TOO_MANY_REQUESTS: "tooManyRequests",
  [NETWORK_ERROR]: "network",
}

/**
 * The form-level message for a failed request, by its backend code
 * (`doc/error-codes.md`). Features pass their own for codes that need a
 * specific sentence; everything else falls back to a generic one.
 */
export function apiErrorMessage(error: unknown): ApiErrorMessage {
  if (!isApiError(error)) return "unknown"
  if (CODES[error.code]) return CODES[error.code]
  if (error.status === 409) return "conflict"
  if (error.status === 403) return "forbidden"
  if (error.status === 404) return "notFound"
  return "unknown"
}
