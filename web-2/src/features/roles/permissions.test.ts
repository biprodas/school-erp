import { describe, expect, it } from "vitest"

import { getPermissionCatalog } from "../../../../backend/src/modules/rbac/permissions.catalog"
import en from "../../../messages/en.json"

import { AREAS, byArea, toggle } from "./permissions"

const catalog = getPermissionCatalog()

describe("role permissions", () => {
  it("place and name everything in the backend's catalog", () => {
    expect(Object.values(AREAS).flat().sort()).toEqual(
      catalog.map((g) => g.resource).sort()
    )
    expect(Object.keys(en.roles.resources).sort()).toEqual(
      catalog.map((g) => g.resource).sort()
    )
    expect(Object.keys(en.roles.actions).sort()).toEqual(
      [
        ...new Set(catalog.flatMap((g) => g.permissions.map((p) => p.action))),
      ].sort()
    )
  })

  it("keep every key when grouped", () => {
    const grouped = byArea(catalog).flatMap((a) => a.groups)
    expect(grouped).toHaveLength(catalog.length)
    // A resource newer than this build still shows.
    const later = { resource: "library", permissions: [] }
    expect(byArea([later])).toEqual([
      { area: "administration", groups: [later] },
    ])
  })

  it("turn viewing on with any action, and everything off with viewing", () => {
    const students = catalog.find((g) => g.resource === "students")!
    const on = toggle(new Set(), students, "students:update", true)
    expect([...on].sort()).toEqual(["students:read", "students:update"])
    expect(toggle(on, students, "students:update", false)).toEqual(
      new Set(["students:read"])
    )
    expect(toggle(on, students, "students:read", false).size).toBe(0)
    const cards = catalog.find((g) => g.resource === "id_cards")!
    expect([...toggle(new Set(), cards, "id_cards:print", true)]).toEqual([
      "id_cards:print",
    ])
  })
})
