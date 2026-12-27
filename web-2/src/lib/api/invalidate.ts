import type { QueryClient, QueryKey } from "@tanstack/react-query"

/**
 * Query keys of the generated client (`src/api/generated`) start with the
 * request path: `["/api/departments", { page: 2 }]` for a list,
 * `["/api/departments/d1"]` for one record. A path matches its own key and
 * every key below it, so `"/api/departments"` covers the lists and the
 * records, and `"/api/departments/d1"` only that record (and its children).
 */
export function matchesApiPath(key: QueryKey, path: string): boolean {
  const [first] = key
  if (typeof first !== "string") return false
  const bare = first.split("?")[0]
  return bare === path || bare.startsWith(`${path}/`)
}

/**
 * Marks the cached queries under `paths` stale and refetches the ones on
 * screen. Call it from a mutation's `onSuccess` (or `onSettled`) with the
 * resource it changed, e.g. `invalidateApi(queryClient, "/api/departments")`
 * after creating, editing or deleting a department.
 */
export function invalidateApi(
  queryClient: QueryClient,
  ...paths: string[]
): Promise<void> {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      paths.some((path) => matchesApiPath(queryKey, path)),
  })
}
