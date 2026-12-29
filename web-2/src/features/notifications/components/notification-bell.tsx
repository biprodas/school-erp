"use client"

import { useQuery } from "@tanstack/react-query"
import { BellIcon } from "lucide-react"
import dynamic from "next/dynamic"
import { useFormatter, useTranslations } from "next-intl"
import { useState } from "react"

import { getNotificationUnreadQueryOptions } from "~/api/generated/tenant-notifications"
import { Button } from "~/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover"
import { Spinner } from "~/components/ui/spinner"

import type { NotificationArea } from "../notification-link"

// Loaded when first opened, to keep the portal's first load small.
const NotificationList = dynamic(
  () => import("./notification-list").then((m) => m.NotificationList),
  {
    ssr: false,
    loading: () => (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    ),
  }
)

/** Badges stop counting here. */
const MAX_BADGE = 99

/**
 * The bell of the staff app and the family portal: the unread count
 * (polled every minute and on focus) and, when opened, the notifications,
 * newest first. Choosing one marks it read and opens its link.
 */
export function NotificationBell({ area }: { area: NotificationArea }) {
  const t = useTranslations("shell.notifications")
  const format = useFormatter()
  const [open, setOpen] = useState(false)
  const unread = useQuery(
    getNotificationUnreadQueryOptions({
      query: { refetchInterval: 60_000, staleTime: 0 },
    })
  )
  const count = unread.data?.unread ?? 0

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={count > 0 ? t("labelUnread", { count }) : t("label")}
          />
        }
      >
        <BellIcon />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] leading-none font-semibold text-white tabular-nums"
          >
            {count > MAX_BADGE
              ? `${format.number(MAX_BADGE)}+`
              : format.number(count)}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(32rem,var(--available-height))] w-88 max-w-[calc(100vw-2rem)] gap-0 p-0"
      >
        <NotificationList
          area={area}
          unread={count}
          onLeave={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  )
}
