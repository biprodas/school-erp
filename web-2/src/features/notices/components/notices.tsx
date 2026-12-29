"use client"

import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { useState } from "react"

import type { ManagedNoticeDto } from "~/api/generated/model"
import { Button } from "~/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"

import { NoticeFeed } from "./notice-feed"
import { NoticeFormSheet } from "./notice-form"
import { SentNotices } from "./sent-notices"

const VIEWS = ["feed", "sent"] as const

/**
 * `/app/notices` (PRD 6.13): the notices addressed to the member, and for
 * those who write or check notices the ones sent, scheduled and expired
 * (`?view=sent`; a teacher sees only their own). Either opens a notice
 * with `?notice=`, which is also where notifications link to.
 */
export function Notices() {
  const t = useTranslations("notices")
  const permissions = usePermissions()
  const mayWrite = allows(permissions, { permission: "notices:manage" })
  const maySeeSent = allows(permissions, {
    permission: ["notices:manage", "notices:read"],
  })
  const [params, setParams] = useQueryStates(
    {
      view: parseAsStringLiteral(VIEWS).withDefault("feed"),
      // The lists' own parameters: a tab starts from its first page.
      notice: parseAsString,
      page: parseAsString,
      q: parseAsString,
      status: parseAsString,
    },
    { history: "push", scroll: false }
  )
  const view = maySeeSent ? params.view : "feed"
  // Keyed per opening, so the last notice doesn't linger in the form.
  const [form, setForm] = useState<{
    key: number
    open: boolean
    notice: ManagedNoticeDto | null
  }>({ key: 0, open: false, notice: null })
  const write = (notice: ManagedNoticeDto | null) =>
    setForm(({ key }) => ({ key: key + 1, open: true, notice }))

  const compose = mayWrite ? (
    <Button onClick={() => write(null)}>
      <PlusIcon data-icon="inline-start" />
      {t("new")}
    </Button>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      {maySeeSent && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            value={view}
            onValueChange={(value) =>
              void setParams({
                view: value as (typeof VIEWS)[number],
                notice: null,
                page: null,
                q: null,
                status: null,
              })
            }
          >
            <TabsList aria-label={t("views.label")}>
              {VIEWS.map((value) => (
                <TabsTrigger key={value} value={value}>
                  {t(`views.${value}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {compose}
        </div>
      )}
      {view === "feed" ? <NoticeFeed /> : <SentNotices onEdit={write} />}
      {mayWrite && (
        <NoticeFormSheet
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          notice={form.notice}
        />
      )}
    </div>
  )
}
