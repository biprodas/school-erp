"use client"

import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/** Label and value pairs in two columns; empty values show a dash. */
export function DetailList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-0.5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A bordered part of a tab, with its heading and optional actions. */
export function Panel({
  id,
  title,
  actions,
  children,
}: {
  id: string
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="rounded-xl border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

/** A tab's own list while it loads, fails or is empty. */
export function TabState({
  query,
  empty,
  children,
}: {
  query: { error: unknown; isPending: boolean; refetch: () => unknown }
  empty: boolean
  /** Shown when there is nothing yet. */
  children: ReactNode
}) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(query.error))}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }
  if (query.isPending) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-2"
      >
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    )
  }
  if (empty) {
    return <p className="text-sm text-muted-foreground">{children}</p>
  }
  return null
}
