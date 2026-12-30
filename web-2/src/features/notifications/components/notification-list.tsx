"use client"

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { CheckCheckIcon } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useFormatter, useNow, useTranslations } from "next-intl"

import {
  notificationFindAll,
  notificationRead,
  notificationReadAll,
} from "~/api/generated/tenant-notifications"
import type { Notification } from "~/api/generated/model"
import { useLeaveGuard } from "~/components/forms/unsaved-changes"
import { Button } from "~/components/ui/button"
import { PopoverTitle } from "~/components/ui/popover"
import { Spinner } from "~/components/ui/spinner"
import { withChild } from "~/features/portal/portal-nav"
import { invalidateApi } from "~/lib/api/invalidate"
import { cn } from "~/lib/utils"

import { notificationLink, type NotificationArea } from "../notification-link"

/** Notifications per "Show older". */
const PAGE_SIZE = 10

const PATH = "/api/notifications"

/** The open bell: the notifications, newest first, and "Mark all read". */
export function NotificationList({
  area,
  unread,
  onLeave,
}: {
  area: NotificationArea
  unread: number
  onLeave: () => void
}) {
  const t = useTranslations("shell.notifications")
  const queryClient = useQueryClient()
  const list = useInfiniteQuery({
    queryKey: [PATH, "bell"],
    queryFn: ({ pageParam, signal }) =>
      notificationFindAll({ page: pageParam, limit: PAGE_SIZE }, { signal }),
    initialPageParam: 1,
    getNextPageParam: ({ meta }) =>
      meta.page < meta.totalPages ? meta.page + 1 : undefined,
    staleTime: 0,
  })
  // In the portal, a notice keeps the child the family is looking at.
  const child = useSearchParams().get("child")
  const hrefOf = (link: string | null) => {
    const href = notificationLink(link, area)
    return href && area === "portal" ? withChild(href, child) : href
  }
  const refresh = () => invalidateApi(queryClient, PATH)
  const readOne = useMutation({
    mutationFn: (id: string) => notificationRead(id),
    onSettled: refresh,
  })
  const readAll = useMutation({
    mutationFn: () => notificationReadAll(),
    onSettled: refresh,
  })

  // One that arrives between two pages moves the rest down: keep each once.
  const items = [
    ...new Map(
      list.data?.pages.flatMap((page) => page.items).map((n) => [n.id, n])
    ).values(),
  ]

  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b py-2 pr-2 pl-3">
        <PopoverTitle>{t("title")}</PopoverTitle>
        <Button
          variant="ghost"
          size="xs"
          disabled={unread === 0 || readAll.isPending}
          onClick={() => readAll.mutate()}
        >
          {readAll.isPending ? <Spinner /> : <CheckCheckIcon />}
          {t("markAllRead")}
        </Button>
      </div>
      {list.isPending ? (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <p className="px-3 py-8 text-center text-muted-foreground">
          {list.isError ? t("loadFailed") : t("empty")}
        </p>
      ) : (
        <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
          <ul aria-label={t("title")}>
            {items.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  href={hrefOf(notification.link)}
                  onRead={() => {
                    if (!notification.readAt) readOne.mutate(notification.id)
                  }}
                  onLeave={onLeave}
                />
              </li>
            ))}
          </ul>
          {list.isFetchNextPageError && (
            <p role="alert" className="px-2 py-1 text-center text-destructive">
              {t("loadFailed")}
            </p>
          )}
          {list.hasNextPage && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              {list.isFetchingNextPage && <Spinner />}
              {t("showOlder")}
            </Button>
          )}
        </div>
      )}
    </>
  )
}

const ROW =
  "flex w-full items-start gap-2.5 rounded-md px-2 py-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"

/** A link when it leads somewhere here, else a button that marks it read. */
function NotificationRow({
  notification,
  href,
  onRead,
  onLeave,
}: {
  notification: Notification
  href: string | null
  onRead: () => void
  onLeave: () => void
}) {
  const t = useTranslations("shell.notifications")
  const format = useFormatter()
  const now = useNow({ updateInterval: 60_000 })
  const guard = useLeaveGuard()
  const unread = !notification.readAt

  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          "mt-1.5 size-2 shrink-0 rounded-full",
          unread ? "bg-primary" : "bg-transparent"
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("line-clamp-2", unread && "font-medium")}>
          {notification.title}
          {unread && <span className="sr-only"> ({t("unread")})</span>}
        </span>
        <span className="line-clamp-2 text-xs break-words text-muted-foreground">
          {notification.body}
        </span>
        <time
          dateTime={notification.createdAt}
          className="text-xs text-muted-foreground"
        >
          {format.relativeTime(new Date(notification.createdAt), now)}
        </time>
      </span>
    </>
  )

  if (!href) {
    return (
      <button type="button" className={ROW} onClick={onRead}>
        {content}
      </button>
    )
  }
  return (
    <Link
      href={href}
      // Ten rows would fetch ten pages the reader may never open.
      prefetch={false}
      className={ROW}
      onClick={onRead}
      onNavigate={(event) => {
        onLeave()
        guard(event, href)
      }}
    >
      {content}
    </Link>
  )
}
