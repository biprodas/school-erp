import { afterEach, describe, expect, it, vi } from "vitest"

import {
  departmentCreate,
  departmentFindAll,
  departmentFindOne,
} from "~/api/generated/tenant-departments"

import { CSRF_HEADER, CSRF_VALUE } from "./client"
import { ApiError } from "./errors"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

function mockFetch(response: Response) {
  const fetchMock = vi.fn(() => Promise.resolve(response))
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

const lastCall = (fetchMock: ReturnType<typeof mockFetch>) => {
  const [url, init] = fetchMock.mock.calls.at(-1) as unknown as [
    string,
    RequestInit,
  ]
  return { url, init, headers: new Headers(init.headers) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

// Generated request functions (`npm run api:generate`) through `orvalFetch`.
describe("generated client", () => {
  it("calls the BFF once under /api and returns a page as items and meta", async () => {
    const meta = { page: 2, limit: 20, total: 21, totalPages: 2 }
    const fetchMock = mockFetch(
      json({ success: true, data: [{ id: "d1", name: "Science" }], meta })
    )

    await expect(departmentFindAll({ page: 2, limit: 20 })).resolves.toEqual({
      items: [{ id: "d1", name: "Science" }],
      meta,
    })
    const { url, init } = lastCall(fetchMock)
    expect(url).toBe("/api/departments?page=2&limit=20")
    expect(init.method).toBe("GET")
  })

  it("returns data for a single record", async () => {
    mockFetch(json({ success: true, data: { id: "d1", name: "Science" } }))

    await expect(departmentFindOne("d1")).resolves.toEqual({
      id: "d1",
      name: "Science",
    })
  })

  it("sends JSON bodies with the CSRF header", async () => {
    const fetchMock = mockFetch(
      json({ success: true, data: { id: "d2", name: "Arts" } }, 201)
    )

    await departmentCreate({ name: "Arts" })
    const { url, init, headers } = lastCall(fetchMock)
    expect(url).toBe("/api/departments")
    expect(init.method).toBe("POST")
    expect(init.body).toBe('{"name":"Arts"}')
    expect(headers.get("content-type")).toBe("application/json")
    expect(headers.get(CSRF_HEADER)).toBe(CSRF_VALUE)
  })

  it("throws ApiError with the backend code", async () => {
    mockFetch(
      json(
        {
          success: false,
          statusCode: 409,
          message: "Department exists",
          code: "UNIQUE_VIOLATION",
        },
        409
      )
    )

    const error = await departmentCreate({ name: "Arts" }).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: "UNIQUE_VIOLATION" })
  })
})
