import { describe, expect, it } from "vitest"

import { exampleNumber, patternProblem, restarts, tokensFor } from "./numbering"
import { profileChanges, profileSchema, type ProfileForm } from "./profile-form"

const TODAY = "2026-03-05"

describe("numbering patterns", () => {
  it("shows a number the way the backend writes it", () => {
    expect(exampleNumber("{YY}{CLASS}{SEQ:4}", TODAY)).toBe("26060042")
    expect(exampleNumber("INV-{YYYY}{MM}-{SEQ:5}", TODAY)).toBe(
      "INV-202603-00042"
    )
    expect(exampleNumber("{SEQ}", TODAY)).toBe("42")
  })

  it("refuses what the backend refuses", () => {
    expect(patternProblem("R-{SEQ:6}", "receipt")).toBeNull()
    expect(patternProblem("  ", "receipt")).toBe("required")
    expect(patternProblem("R-{YYYY}", "receipt")).toBe("patternSequence")
    expect(patternProblem("{SEQ}{SEQ:2}", "receipt")).toBe("patternSequence")
    expect(patternProblem("{YEAR}-{SEQ}", "receipt")).toBe("patternPart")
    expect(patternProblem("x".repeat(41), "receipt")).toBe("tooLong")
  })

  it("allows the class only in student IDs", () => {
    expect(patternProblem("{CLASS}{SEQ}", "studentId")).toBeNull()
    expect(patternProblem("{CLASS}{SEQ}", "receipt")).toBe("patternPart")
    expect(tokensFor("receipt")).not.toContain("{CLASS}")
  })

  it("knows which numbers start again", () => {
    expect(restarts("receipt", "R-{YYYY}-{SEQ}")).toBe(true)
    expect(restarts("receipt", "R-{SEQ}")).toBe(false)
    expect(restarts("certificate", "C-{YYYY}-{SEQ}")).toBe(false)
  })
})

const form: ProfileForm = {
  name: "Acme School",
  nameBn: "",
  type: "school",
  eiin: "",
  establishedYear: "",
  line1: "",
  line2: "",
  area: "",
  district: "Dhaka",
  postCode: "",
  phone: "",
  email: "",
  website: "",
  principalName: "",
  examControllerName: "",
  color: "",
  tagline: "",
  footerText: "",
  showLogo: true,
  showAddress: true,
  showContact: true,
  showEiin: true,
}

describe("school profile", () => {
  it("sends only what changed, to where it is kept", () => {
    expect(profileChanges(form, form)).toEqual({
      organization: null,
      profile: null,
    })
    expect(
      profileChanges(form, {
        ...form,
        eiin: "108000",
        district: "",
        website: "acme.edu.bd",
        establishedYear: "1985",
        color: "#1d4ed8",
        showEiin: false,
      })
    ).toEqual({
      organization: { eiin: "108000" },
      profile: {
        address: { district: null },
        website: "https://acme.edu.bd",
        establishedYear: 1985,
        colors: { primary: "#1d4ed8" },
        letterhead: { showEiin: false },
      },
    })
  })

  it("checks each detail", () => {
    const errors = (patch: Partial<ProfileForm>) => {
      const result = profileSchema.safeParse({ ...form, ...patch })
      return result.success
        ? {}
        : Object.fromEntries(
            result.error.issues.map((i) => [i.path.join("."), i.message])
          )
    }
    expect(errors({})).toEqual({})
    expect(errors({ website: "https://acme.edu.bd/about" })).toEqual({})
    expect(
      errors({
        name: "A",
        eiin: "12",
        email: "acme",
        website: "acme",
        color: "green",
        establishedYear: "85",
      })
    ).toEqual({
      name: "schoolNameTooShort",
      eiin: "eiinInvalid",
      email: "emailInvalid",
      website: "websiteInvalid",
      color: "colorInvalid",
      establishedYear: "yearInvalid",
    })
  })
})
