import { expect, it } from "vitest"

import { previewText, templateSchema } from "./templates"

it("fills the preview in, leaving unknown names as written", () => {
  expect(previewText("Notice: {title}", "en")).toBe("Notice: Sports day")
  expect(previewText("{titel} {constructor}", "en")).toBe(
    "{titel} {constructor}"
  )
  expect(previewText("{student_name}", "bn")).toBe("রাফি আহমেদ")
})

it("accepts only the template's own placeholders", () => {
  const schema = templateSchema(["title", "summary"])
  const parse = (subject: string, body = "x") =>
    schema.safeParse({ subject, body }).error?.issues.map((i) => i.message)
  expect(parse("New: {title}", "{summary}")).toBeUndefined()
  expect(parse("New: {Title}")).toEqual(["unknownPlaceholder"])
  expect(parse("New", "{student name}")).toEqual(["unknownPlaceholder"])
  expect(parse("  ")).toEqual(["required"])
  expect(parse("x".repeat(201))).toEqual(["tooLong"])
})
