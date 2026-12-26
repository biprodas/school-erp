"use client"

import {
  parseAsNumberLiteral,
  parseAsInteger,
  useQueryStates,
  type UseQueryStatesKeysMap,
  type Values,
} from "nuqs"
import { useCallback } from "react"

/** Page sizes offered under a list; the backend's limit is 100. */
export const PAGE_SIZES = [20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]

const pageParsers = {
  page: parseAsInteger.withDefault(1),
  limit: parseAsNumberLiteral(PAGE_SIZES).withDefault(20),
}

/**
 * A list's page, page size and filters, kept in the URL (`?page=2&status=
 * active`), so they survive a reload, a shared link and the back button.
 * Defaults stay out of the URL. Pass the filters as nuqs parsers:
 *
 *   const list = useListParams({ status: parseAsStringLiteral(["active"]) })
 *   useDepartmentFindAll(list.query)
 *
 * Changing a filter goes back to page 1.
 */
export function useListParams<Filters extends UseQueryStatesKeysMap>(
  filters: Filters = {} as Filters
) {
  const [values, setValues] = useQueryStates(
    { ...pageParsers, ...filters },
    { history: "push", scroll: false }
  )

  const setPage = useCallback(
    (page: number) => setValues({ page: Math.max(1, page) } as never),
    [setValues]
  )
  const setPageSize = useCallback(
    (limit: PageSize) => setValues({ limit, page: 1 } as never),
    [setValues]
  )
  const setFilter = useCallback(
    <K extends keyof Filters & string>(
      key: K,
      value: Values<Filters>[K] | null,
      { replace = false }: { replace?: boolean } = {}
    ) =>
      setValues({ [key]: value, page: 1 } as never, {
        history: replace ? "replace" : "push",
      }),
    [setValues]
  )
  const clearFilters = useCallback(
    () =>
      setValues(
        Object.fromEntries(
          [...Object.keys(filters), "page"].map((key) => [key, null])
        ) as never
      ),
    [filters, setValues]
  )

  const { page, limit, ...rest } = values as Values<typeof pageParsers> &
    Values<Filters>
  const filterValues = rest as unknown as Values<Filters>
  const filtered = Object.values(filterValues).some(
    (value) => value !== null && value !== undefined && value !== ""
  )

  return {
    page,
    pageSize: limit as PageSize,
    filters: filterValues,
    /** True when any filter is set (for the "no matches" empty state). */
    filtered,
    /** `?page=&limit=` plus the set filters, for the list endpoint. */
    query: { page, limit, ...withoutEmpty(filterValues) },
    setPage,
    setPageSize,
    setFilter,
    clearFilters,
  }
}

/** Drops unset filters so they aren't sent (the backend rejects `null`). */
function withoutEmpty<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== null && value !== undefined && value !== ""
    )
  ) as Partial<T>
}

export type ListParams<Filters extends UseQueryStatesKeysMap> = ReturnType<
  typeof useListParams<Filters>
>
