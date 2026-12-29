import { describe, expect, it } from "vitest"

import { fromLocalInput, toLocalInput } from "~/lib/format"

import { expiryOf, lastDayOf, noticeSchema } from "./schemas"

const DHAKA = "Asia/Dhaka"
const notice = {
  title: "Picnic",
  body: "On Thursday.",
  type: "all" as const,
  ids: [],
  when: "now" as const,
  publishAt: "",
  until: "",
  pinned: false,
  isPublic: false,
  attachments: [],
}
const issues = (extra: object) =>
  noticeSchema(DHAKA)
    .safeParse({ ...notice, ...extra })
    .error?.issues.map((i) => [i.path.join("."), i.message]) ?? []

describe("notice times", () => {
  it("reads and writes the school's time, wherever the browser is", () => {
    const iso = "2026-12-29T18:30:00.000Z"
    expect(toLocalInput(iso, DHAKA)).toBe("2026-12-30T00:30")
    expect(fromLocalInput("2026-12-30T00:30", DHAKA)).toBe(iso)
    expect(toLocalInput(iso, "America/New_York")).toBe("2026-12-29T13:30")
  })

  it("keeps a notice up to the end of its last day", () => {
    expect(expiryOf("2026-12-31", DHAKA)).toBe("2026-12-31T18:00:00.000Z")
    expect(lastDayOf("2026-12-31T18:00:00.000Z", DHAKA)).toBe("2026-12-31")
  })
})

describe("noticeSchema", () => {
  it("takes a notice for everyone, now", () => {
    expect(issues({})).toEqual([])
  })

  it("needs somebody to reach, and a time ahead", () => {
    expect(issues({ type: "class" })).toEqual([["ids", "chooseOne"]])
    expect(issues({ when: "later" })).toEqual([["publishAt", "required"]])
    expect(issues({ when: "later", publishAt: "2020-01-01T08:00" })).toEqual([
      ["publishAt", "futureTime"],
    ])
    expect(
      issues({
        when: "later",
        publishAt: "2999-01-02T08:00",
        until: "2999-01-01",
      })
    ).toEqual([["until", "endBeforeStart"]])
  })
})
