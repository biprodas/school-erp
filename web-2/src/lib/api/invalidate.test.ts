import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it } from "vitest"

import { invalidateApi, matchesApiPath } from "./invalidate"

describe("matchesApiPath", () => {
  it("matches the path's lists and records, not its neighbours", () => {
    expect(matchesApiPath(["/api/departments"], "/api/departments")).toBe(true)
    expect(
      matchesApiPath(["/api/departments", { page: 2 }], "/api/departments")
    ).toBe(true)
    expect(matchesApiPath(["/api/departments/d1"], "/api/departments")).toBe(
      true
    )
    expect(
      matchesApiPath(["/api/departments-archive"], "/api/departments")
    ).toBe(false)
    expect(matchesApiPath(["/api/designations"], "/api/departments")).toBe(
      false
    )
    expect(matchesApiPath(["academics", "classes"], "/api/classes")).toBe(false)
  })

  it("narrows to one record", () => {
    expect(matchesApiPath(["/api/departments/d1"], "/api/departments/d1")).toBe(
      true
    )
    expect(matchesApiPath(["/api/departments/d2"], "/api/departments/d1")).toBe(
      false
    )
  })
})

describe("invalidateApi", () => {
  it("marks only the resource's queries stale", async () => {
    const client = new QueryClient()
    const keys = [
      ["/api/departments", { page: 1 }],
      ["/api/departments/d1"],
      ["/api/designations"],
    ]
    for (const key of keys) client.setQueryData(key, {})

    await invalidateApi(client, "/api/departments")

    const stale = keys.map((key) => client.getQueryState(key)?.isInvalidated)
    expect(stale).toEqual([true, true, false])
  })
})
