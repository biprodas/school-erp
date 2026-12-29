"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { InboxIcon, PaperclipIcon, PinIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useEffect } from "react"

import {
  noticeAttachment,
  noticeRead,
  useNoticeFeed,
  useNoticeFindOne,
} from "~/api/generated/tenant-notices"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { NoticeAttachments } from "./notice-parts"

/** The notices addressed to the member: pinned first, then newest. */
export function NoticeFeed() {
  const t = useTranslations("notices")
  const td = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const list = useListParams()
  const [openId, setOpenId] = useQueryState(
    "notice",
    parseAsString.withOptions({ history: "push", scroll: false })
  )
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
      <NoticeSheet id={openId} onClose={() => void setOpenId(null)} />
    </>
  )
}

/** One notice to read; opening it marks it read. */
function NoticeSheet({
  id,
  onClose,
}: {
  id: string | null
  onClose: () => void
}) {
  const t = useTranslations("notices")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const query = useNoticeFindOne(id ?? "", {
    query: { enabled: id !== null, retry: false },
  })
  const notice = id === null ? undefined : query.data
  const { mutate: markRead } = useMutation({
    mutationFn: (noticeId: string) => noticeRead(noticeId),
    onSuccess: (_, noticeId) =>
      invalidateApi(
        queryClient,
        "/api/notices/feed",
        `/api/notices/${noticeId}`,
        // Reading it also clears its notification from the bell.
        "/api/notifications"
      ),
  })
  const unreadId = notice && !notice.read ? notice.id : null
  useEffect(() => {
    if (unreadId) markRead(unreadId)
  }, [unreadId, markRead])

  // A link from an old notification: expired, removed or not for them.
  const gone =
    isApiError(query.error) && [400, 404].includes(query.error.status)

  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="pr-6 break-words">
            {notice?.title ?? t("notice")}
          </SheetTitle>
          <SheetDescription>
            {notice
              ? notice.authorName
                ? t("byOn", {
                    name: notice.authorName,
                    date: f.dateTime(notice.publishAt),
                  })
                : f.dateTime(notice.publishAt)
              : query.isError
                ? null
                : t("loading")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-4">
          {query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {gone ? t("gone") : ta(apiErrorMessage(query.error))}
            </p>
          ) : !notice ? (
            <Skeleton className="h-48" />
          ) : (
            <>
              <p className="text-sm leading-relaxed break-words whitespace-pre-line">
                {notice.body}
              </p>
              <NoticeAttachments
                files={notice.attachments}
                linkTo={(fileId) => noticeAttachment(notice.id, fileId)}
              />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
