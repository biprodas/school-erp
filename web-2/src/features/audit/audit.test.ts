import { describe, expect, it } from "vitest"

import { AUDIT_ACTIONS } from "../../../../backend/src/modules/audit/audit-actions"
import en from "../../../messages/en.json"

import { actionKey, actionParam, ACTIONS } from "./actions"
import { changesOf } from "./changes"

/** Recorded only on the platform's own log. */
const PLATFORM =
  /^(organization|signup|membership|queue_board)\.|^auth\.google_signin$/

describe("audit actions", () => {
  it("cover and name everything the backend records in a school", () => {
    const known = Object.values(ACTIONS).flat().sort()
    expect(known).toEqual(
      Object.values(AUDIT_ACTIONS)
        .filter((action) => !PLATFORM.test(action))
        .sort()
    )
    expect(Object.keys(en.audit.actions).sort()).toEqual(
      known.map(actionKey).sort()
    )
  })

  it("filter by an area or one action", () => {
    expect(actionParam("attendance")).toBe(
      "attendance.corrected,student_leave.approved,student_leave.rejected"
    )
    expect(actionParam("role.created")).toBe("role.created")
  })
})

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
