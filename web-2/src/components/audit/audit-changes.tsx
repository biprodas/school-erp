"use client"

import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { changesOf } from "~/lib/audit-changes"

/**
 * The fields that changed with their old and new values. Something new,
 * deleted or just noted has one side only, so it's a plain list.
 */
export function AuditChanges({
  before,
  after,
  field,
  value,
}: {
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  /** A field's name in words. */
  field: (key: string) => string
  /** A value in words, given the field it belongs to. */
  value: (raw: unknown, key: string) => string
}) {
  const t = useTranslations("audit")
  const changes = changesOf(before, after)
  if (!changes.length) return null
  const both = before !== null && after !== null

  return (
    <section aria-labelledby="audit-changes" className="flex flex-col gap-2">
      <h3 id="audit-changes" className="font-medium">
        {both ? t("changes") : before ? t("asItWas") : t("details")}
      </h3>
      <dl className="flex flex-col divide-y rounded-lg border">
        {changes.map((change) => {
          const key = change.path.at(-1) ?? ""
          const show = (raw: unknown) => value(raw, key)
          return (
            <div
              key={change.path.join(".")}
              className="flex flex-col gap-1 px-3 py-2.5"
            >
              <dt className="font-medium break-words">
                {change.path.map((part) => field(part)).join(" › ")}
              </dt>
              {change.kind === "list" ? (
                <>
                  {change.added.length > 0 && (
                    <Side label={t("added")}>{show(change.added)}</Side>
                  )}
                  {change.removed.length > 0 && (
                    <Side label={t("removed")}>{show(change.removed)}</Side>
                  )}
                </>
              ) : both && change.before !== undefined ? (
                <>
                  <Side label={t("before")}>{show(change.before)}</Side>
                  <Side label={t("after")}>{show(change.after)}</Side>
                </>
              ) : (
                <dd className="break-words whitespace-pre-line">
                  {show(change.before ?? change.after)}
                </dd>
              )}
            </div>
          )
        })}
      </dl>
    </section>
  )
}

function Side({ label, children }: { label: string; children: ReactNode }) {
  return (
    <dd className="grid grid-cols-[5rem_1fr] gap-x-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words whitespace-pre-line">
        {children}
      </span>
    </dd>
  )
}
