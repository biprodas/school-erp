// @vitest-environment node
import { describe, expect, it } from "vitest"

// The backend's rules, imported as source: plain constants, no Nest.
import { FILE_PURPOSES } from "../../../../backend/src/modules/files/file-purposes"

import {
  acceptFor,
  checkFile,
  typesFor,
  UPLOAD_PURPOSES,
} from "./file-purposes"

const MB = 1024 * 1024
const file = (name: string, type: string, size = 1000) =>
  new File([new Uint8Array(size)], name, { type })

describe("upload purposes", () => {
  it("match the backend's (backend/src/modules/files/file-purposes.ts)", () => {
    const backend = Object.fromEntries(
      Object.entries(FILE_PURPOSES)
        .filter(([name]) => name !== "generated")
        .map(([name, rule]) => [
          name,
          { mimes: [...rule.mimes], maxBytes: rule.maxBytes },
        ])
    )
    const ours = Object.fromEntries(
      Object.entries(UPLOAD_PURPOSES).map(([name, rule]) => [
        name,
        { mimes: [...rule.mimes], maxBytes: rule.maxBytes },
      ])
    )
    expect(ours).toEqual(backend)
  })

  it("refuses the wrong type and files that are too large", () => {
    expect(checkFile(file("me.png", "image/png"), "student_photo")).toBeNull()
    expect(checkFile(file("cv.pdf", "application/pdf"), "student_photo")).toBe(
      "type"
    )
    expect(
      checkFile(file("big.jpg", "image/jpeg", 3 * MB), "student_photo")
    ).toBe("size")
    // Some browsers report no type for CSV: the extension decides.
    expect(checkFile(file("students.csv", ""), "import")).toBeNull()
  })

  it("describes what is accepted", () => {
    expect(typesFor("attachment")).toBe("PNG, JPG, WebP, PDF")
    expect(acceptFor("import")).toContain(".xlsx")
  })
})
