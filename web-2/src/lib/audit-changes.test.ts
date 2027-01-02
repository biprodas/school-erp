import { describe, expect, it } from "vitest"

import { changesOf } from "./audit-changes"

describe("changesOf", () => {
  it("lists only what differs, into nested groups", () => {
    expect(
      changesOf(
        { a: 1, same: true, group: { x: "old", y: 2 } },
        { a: 2, same: true, group: { x: "new", y: 2 }, reason: "why" }
      )
    ).toEqual([
      { path: ["a"], kind: "value", before: 1, after: 2 },
      { path: ["group", "x"], kind: "value", before: "old", after: "new" },
      { path: ["reason"], kind: "value", before: undefined, after: "why" },
    ])
  })

  it("shows what a list gained and lost, or both when only reordered", () => {
    expect(changesOf({ p: ["a", "b"] }, { p: ["b", "c"] })).toEqual([
      { path: ["p"], kind: "list", added: ["c"], removed: ["a"] },
    ])
    expect(changesOf({ p: ["a", "b"] }, { p: ["b", "a"] })).toEqual([
      { path: ["p"], kind: "value", before: ["a", "b"], after: ["b", "a"] },
    ])
  })

  it("lists every field of something new", () => {
    expect(changesOf(null, { name: "Clerk", tags: ["x"] })).toHaveLength(2)
    expect(changesOf(null, null)).toEqual([])
  })
})
