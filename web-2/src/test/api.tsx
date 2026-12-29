import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { withNuqsTestingAdapter } from "nuqs/adapters/testing"
import type { ReactNode } from "react"
import { vi } from "vitest"

import en from "../../messages/en.json"
import { authKeys } from "~/features/auth/api"

/** A backend envelope with `data` (and `meta` for a page). */
export const ok = (data: unknown, meta?: unknown, status = 200) =>
  new Response(
    JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }),
    { status, headers: { "content-type": "application/json" } }
  )

/** A one-page list. */
export const page = (items: unknown[]) =>
  ok(items, { page: 1, limit: 100, total: items.length, totalPages: 1 })

/** A backend error envelope. */
export const fail = (status: number, code: string, extra: object = {}) =>
  new Response(
    JSON.stringify({ success: false, statusCode: status, code, ...extra }),
    { status, headers: { "content-type": "application/json" } }
  )

export interface ApiCall {
  method: string
  path: string
  query: URLSearchParams
  headers: Headers
  body: unknown
}

/**
 * Stubs `fetch` for the BFF: `answer` gets each call and returns a
 * Response, or undefined for an empty page (GET) or `{}` (writes). The
 * session and school display settings are answered already. `writes()`
 * lists the non-GET calls made so far.
 */
export function mockApi(answer: (call: ApiCall) => Response | undefined) {
  const calls: ApiCall[] = []
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, "http://school.test")
    const method = init?.method ?? "GET"
    let body: unknown = init?.body
    if (typeof body === "string") body = JSON.parse(body)
    const headers = new Headers(init?.headers)
    const call = { method, path: pathname, query: searchParams, headers, body }
    calls.push(call)
    const answered = answer(call)
    if (answered) return Promise.resolve(answered)
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        ok({ isAdmin: true, permissions: [], plan: { modules: [] } })
      )
    }
    if (pathname === "/api/settings/display") {
      return Promise.resolve(
        ok({ locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" } })
      )
    }
    return Promise.resolve(method === "GET" ? page([]) : ok({}))
  })
  vi.stubGlobal("fetch", fetchMock)
  return {
    calls,
    writes: () => calls.filter((c) => c.method !== "GET"),
  }
}

/**
 * Renders inside the query client, English messages and a URL state
 * adapter (starting at `searchParams`, keeping what the page writes to it),
 * as a school admin, or as staff holding only `permissions`.
 */
export function renderApp(
  node: ReactNode,
  searchParams = "",
  permissions?: string[]
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(authKeys.me, {
    isAdmin: !permissions,
    permissions: permissions ?? [],
    plan: { modules: [] },
  })
  const Nuqs = withNuqsTestingAdapter({ searchParams, hasMemory: true })
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <Nuqs>{node}</Nuqs>
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}
