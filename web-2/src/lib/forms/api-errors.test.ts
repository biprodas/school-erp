import { describe, expect, it } from "vitest"

import { ApiError, NETWORK_ERROR } from "~/lib/api/errors"

import { apiErrorMessage, serverFieldErrors } from "./api-errors"

const apiError = (
  status: number,
  code: string,
  details: Record<string, unknown> = {}
) => new ApiError({ status, code, messages: [], details })

describe("serverFieldErrors", () => {
  it("names each field with the message for its first constraint", () => {
    const error = apiError(400, "VALIDATION_FAILED", {
      fields: [
        { path: "name", constraints: ["maxLength"], messages: [] },
        { path: "address.line1", constraints: ["isDefined"], messages: [] },
        { path: "extra", constraints: ["whitelistValidation"], messages: [] },
        { path: "odd", constraints: ["somethingNew"], messages: [] },
      ],
    })
    expect(serverFieldErrors(error)).toEqual([
      { path: "name", message: "tooLong" },
      { path: "address.line1", message: "required" },
      { path: "extra", message: "unexpectedField" },
      { path: "odd", message: "invalid" },
    ])
  })

  it("is empty for other errors and malformed details", () => {
    expect(serverFieldErrors(apiError(409, "UNIQUE_VIOLATION"))).toEqual([])
    expect(
      serverFieldErrors(apiError(400, "VALIDATION_FAILED", { fields: "x" }))
    ).toEqual([])
    expect(serverFieldErrors(new Error("boom"))).toEqual([])
  })
})

describe("apiErrorMessage", () => {
  it("maps known codes, then falls back by status", () => {
    expect(apiErrorMessage(apiError(409, "UNIQUE_VIOLATION"))).toBe(
      "alreadyExists"
    )
    expect(apiErrorMessage(apiError(0, NETWORK_ERROR))).toBe("network")
    expect(apiErrorMessage(apiError(409, "SECTION_HAS_STUDENTS"))).toBe(
      "conflict"
    )
    expect(apiErrorMessage(apiError(500, "INTERNAL_ERROR"))).toBe("unknown")
    expect(apiErrorMessage("nope")).toBe("unknown")
  })
})
