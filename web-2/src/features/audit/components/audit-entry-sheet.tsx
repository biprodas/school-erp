"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"
import { type ReactNode } from "react"

import type { AuditLogEntryDto } from "~/api/generated/model"
import { AuditChanges } from "~/components/audit/audit-changes"
import { Button } from "~/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { describeUserAgent } from "~/lib/user-agent"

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
        <AuditChanges
          before={entry.before}
          after={entry.after}
          field={(key) => text.field(key, entry.names)}
          value={(raw, key) => text.value(raw, key, entry.names)}
        />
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
