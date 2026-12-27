import { apiRequest } from "./client"
import type { ApiError } from "./errors"

/**
 * The fetcher of the generated client (`orval.config.ts`). The OpenAPI
 * paths carry the backend's `/api` prefix, which `apiRequest` adds itself
 * (the same-origin BFF lives at `/api`), so it is dropped here; the query
 * string orval built stays on the path.
 */
export function orvalFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const path = url.startsWith("/api/") ? url.slice("/api".length) : url
  return apiRequest<T>(path, init)
}

export default orvalFetch

/** What a generated hook's `error` is: every failure becomes `ApiError`. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export type ErrorType<Body> = ApiError
