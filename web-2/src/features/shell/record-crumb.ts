"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { create } from "zustand"

const useRecordCrumbs = create<{
  labels: Record<string, string>
  set: (path: string, label: string | null) => void
}>((set) => ({
  labels: {},
  set: (path, label) =>
    set((state) => {
      const labels = { ...state.labels }
      if (label) labels[path] = label
      else delete labels[path]
      return { labels }
    }),
}))

/**
 * Names the record a detail page shows (`/dashboard/students/<id>`), so
 * the breadcrumb ends with it after a link to the list: Students ›
 * Rafiq Ahmed. Pass undefined while it loads.
 */
export function useRecordCrumb(label: string | null | undefined) {
  const pathname = usePathname()
  const set = useRecordCrumbs((state) => state.set)
  useEffect(() => {
    set(pathname, label ?? null)
    return () => set(pathname, null)
  }, [pathname, label, set])
}

/** The record name set for `pathname`, if any. */
export const useRecordLabel = (pathname: string) =>
  useRecordCrumbs((state) => state.labels[pathname])
