"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"
import { type ReactNode } from "react"

import type { AuditLogEntryDto } from "~/api/generated/model"
import { Button } from "~/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { describeUserAgent } from "~/features/account/user-agent"

import { changesOf } from "../changes"
import { useAuditText } from "../use-audit-text"

/** Records with a page of their own. */
const PAGES: Record<string, string> = {
  student: "/app/students",
  employee: "/app/staff",
  role: "/app/admin/roles",
}
/** Sign-ins are records too, but nothing else ever happens to one. */
const NO_HISTORY = new Set(["session", "template"])

/** One entry of the log: who, when, from where, and what changed. */
export function AuditEntrySheet({
  entry,
  onClose,
  onShowActor,
  onShowRecord,
}: {
  entry: AuditLogEntryDto | undefined
  onClose: () => void
  onShowActor: (userId: string) => void
  onShowRecord: (record: string) => void
}) {
  const t = useTranslations("audit")
  return (
    <Sheet
      open={entry !== undefined}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {entry && (
          <Entry
            entry={entry}
            actions={
              <>
                {entry.actorUserId && (
                  <Button
                    variant="outline"
                    onClick={() => onShowActor(entry.actorUserId!)}
                  >
                    {t("showActor")}
                  </Button>
                )}
                {entry.entityType &&
                  entry.entityId &&
                  !NO_HISTORY.has(entry.entityType) && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        onShowRecord(`${entry.entityType}:${entry.entityId}`)
                      }
                    >
                      {t("showRecord")}
                    </Button>
                  )}
              </>
            }
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Entry({
  entry,
  actions,
}: {
  entry: AuditLogEntryDto
  actions: ReactNode
}) {
  const t = useTranslations("audit")
  const f = useSchoolFormat()
  const text = useAuditText()
  const entity = text.entity(entry)
  const page = entry.entityType && PAGES[entry.entityType]
  const gone = entry.action.endsWith(".deleted")
  const { browser, os } = describeUserAgent(entry.userAgent)
  const device = [browser, os].filter(Boolean).join(" · ")

  return (
    <>
      <SheetHeader>
        <SheetTitle className="pr-6 break-words">
          {text.action(entry.action)}
        </SheetTitle>
        <SheetDescription>{f.dateTime(entry.createdAt)}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-6 px-4 pb-6 text-sm">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Item label={t("actor")}>{text.actor(entry)}</Item>
          {entity && (
            <Item label={t("record")}>
              {page && !gone ? (
                <Link
                  href={`${page}/${entry.entityId}`}
                  className="underline underline-offset-4"
                >
                  {entity}
                </Link>
              ) : (
                entity
              )}
            </Item>
          )}
          {device && <Item label={t("device")}>{device}</Item>}
          {entry.ip && <Item label={t("ip")}>{entry.ip}</Item>}
        </dl>
        <Changes entry={entry} />
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
    </>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

/**
 * The fields that changed with their old and new values. Something new,
 * deleted or just noted has one side only, so it's a plain list.
 */
function Changes({ entry }: { entry: AuditLogEntryDto }) {
  const t = useTranslations("audit")
  const text = useAuditText()
  const { before, after, names } = entry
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
          const show = (raw: unknown) => text.value(raw, key, names)
          return (
            <div
              key={change.path.join(".")}
              className="flex flex-col gap-1 px-3 py-2.5"
            >
              <dt className="font-medium break-words">
                {change.path.map((part) => text.field(part, names)).join(" › ")}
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
