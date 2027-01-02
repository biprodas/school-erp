import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { AUDIT_ACTIONS } from "../../../../backend/src/modules/audit/audit-actions"
import {
  PLAN_LIMIT_KEYS,
  PLAN_MODULES as BACKEND_MODULES,
  PlanCode,
} from "../../../../backend/src/modules/plans/plans.catalog"
import en from "../../../messages/en.json"

import { PLATFORM_PERMISSIONS, STAFF_ROLES } from "./access/permissions"
import { actionKey, actionParam, PLATFORM_ACTIONS } from "./audit-logs/actions"
import { PLAN_CODES } from "./organizations/schemas"
import { LIMIT_KEYS, PLAN_MODULES } from "./plans/modules"

describe("the console's copies of backend catalogs", () => {
  it("has every permission and console role", () => {
    // Read as text: the file imports through the backend's own `~` alias.
    const source = readFileSync(
      "../backend/src/common/auth/platform-permissions.ts",
      "utf8"
    )
    const keys = [...source.matchAll(/^ {2}[A-Z_]+: '([a-z_]+:[a-z]+)',$/gm)]
    expect([...PLATFORM_PERMISSIONS].sort()).toEqual(
      keys.map((match) => match[1]).sort()
    )
    const roles = [
      ...source.matchAll(/^ {2}\[PlatformRole\.([A-Z_]+)\]: (.*)$/gm),
    ]
    expect([...STAFF_ROLES].sort()).toEqual(
      roles
        .filter((match) => match[2] !== "[],")
        .map((match) => match[1]!.toLowerCase())
        .sort()
    )
  })

  it("has every plan, module and limit, each with a name", () => {
    expect([...PLAN_CODES].sort()).toEqual(Object.values(PlanCode).sort())
    expect([...PLAN_MODULES].sort()).toEqual(
      Object.values(BACKEND_MODULES).sort()
    )
    expect(Object.keys(en.admin.modules).sort()).toEqual(
      [...PLAN_MODULES].sort()
    )
    expect([...LIMIT_KEYS]).toEqual([...PLAN_LIMIT_KEYS])
  })

  it("filters by and names every platform action", () => {
    const known = Object.values(PLATFORM_ACTIONS).flat() as string[]
    const onPlatform = Object.values(AUDIT_ACTIONS).filter((action) =>
      /^(organization|signup|membership|plan|platform_user|queue_board)\./.test(
        action
      )
    )
    expect(known).toEqual(expect.arrayContaining(onPlatform))
    const names = { ...en.audit.actions, ...en.admin.audit.actions }
    expect(Object.keys(names)).toEqual(
      expect.arrayContaining(known.map(actionKey))
    )
    expect(actionParam("platform").split(",")).toContain("plan.updated")
    expect(actionParam("auth.login")).toBe("auth.login")
  })
})
