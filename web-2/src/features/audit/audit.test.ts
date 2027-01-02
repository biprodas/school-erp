import { describe, expect, it } from "vitest"

import { AUDIT_ACTIONS } from "../../../../backend/src/modules/audit/audit-actions"
import en from "../../../messages/en.json"

import { actionKey, actionParam, ACTIONS } from "./actions"

/** Recorded only on the platform's own log. */
const PLATFORM =
  /^(organization|signup|membership|queue_board|plan|platform_user)\.|^auth\.google_signin$/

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
