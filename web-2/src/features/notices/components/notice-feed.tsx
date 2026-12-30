"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { InboxIcon, PaperclipIcon, PinIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState } from "react"

import { useNoticeFeed } from "~/api/generated/tenant-notices"
import { DataTablePagination } from "~/components/data-table/data-table-pagination"
import { useListParams } from "~/components/data-table/use-list-params"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

// Loaded when a notice is first opened: families read this list on slow phones.
const NoticeSheet = dynamic(
  () => import("./notice-sheet").then((m) => m.NoticeSheet),
  { ssr: false }
)

/** The notices addressed to the member: pinned first, then newest. */
export function NoticeFeed({
  onRead,
}: {
  /** After one is marked read, for lists kept elsewhere. */
  onRead?: () => void
}) {
  const t = useTranslations("notices")
  const td = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const list = useListParams()
  const [openId, setOpenId] = useQueryState(
    "notice",
    parseAsString.withOptions({ history: "push", scroll: false })
  )
  // Stays once opened, so it can close smoothly.
  const [sheetNeeded, setSheetNeeded] = useState(openId !== null)
  if (openId !== null && !sheetNeeded) setSheetNeeded(true)
  const query = useNoticeFeed(
    { page: list.page, limit: list.pageSize },
    // Written by others while this is open.
    { query: { placeholderData: keepPreviousData, staleTime: 0 } }
  )
  const notices = query.data?.items ?? []

  return (
    <>
      {query.isError ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="text-sm text-destructive">
            {ta(apiErrorMessage(query.error))}
          </p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {td("retry")}
          </Button>
        </div>
      ) : query.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : notices.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon />
            </EmptyMedia>
            <EmptyTitle>{t("feedEmpty")}</EmptyTitle>
            <EmptyDescription>{t("feedEmptyHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <ul
            aria-label={t("views.feed")}
            className="flex flex-col divide-y rounded-xl border"
          >
            {notices.map((notice) => (
              <li
                key={notice.id}
                className="relative flex gap-3 p-4 transition-colors hover:bg-muted/50"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-2 size-2 shrink-0 rounded-full",
                    notice.read ? "bg-transparent" : "bg-primary"
                  )}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* The whole row opens it: the button covers the row. */}
                    <button
                      type="button"
                      onClick={() => void setOpenId(notice.id)}
                      className={cn(
                        "min-w-0 text-left break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/50",
                        !notice.read && "font-semibold"
                      )}
                    >
                      {notice.title}
                      {!notice.read && (
                        <span className="sr-only"> ({t("unread")})</span>
                      )}
                    </button>
                    {notice.pinned && (
                      <Badge variant="secondary">
                        <PinIcon data-icon="inline-start" />
                        {t("pinned")}
                      </Badge>
                    )}
                  </div>
                  <p className="line-clamp-2 text-sm break-words text-muted-foreground">
                    {notice.body}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                    <span>
                      {notice.authorName
                        ? t("byOn", {
                            name: notice.authorName,
                            date: f.date(notice.publishAt),
                          })
                        : f.date(notice.publishAt)}
                    </span>
                    {notice.attachments.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <PaperclipIcon aria-hidden className="size-3" />
                        {t("files", { count: notice.attachments.length })}
                      </span>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {query.data && (
            <DataTablePagination meta={query.data.meta} paging={list} />
          )}
        </>
      )}
      {sheetNeeded && (
        <NoticeSheet
          id={openId}
          onClose={() => void setOpenId(null)}
          onRead={onRead}
        />
      )}
    </>
  )
}
