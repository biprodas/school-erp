// @vitest-environment node
import { describe, expect, it } from "vitest"

import { PLAN_MODULES as BACKEND } from "../../../../backend/src/modules/plans/plans.catalog"

import { PLAN_MODULES } from "./plan-modules"

describe("plan modules", () => {
  it("match the backend's (backend/src/modules/plans/plans.catalog.ts)", () => {
    expect([...PLAN_MODULES].sort()).toEqual(Object.values(BACKEND).sort())
  })
})
