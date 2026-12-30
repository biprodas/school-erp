"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"

import { NoticeFeed } from "~/features/notices/components/notice-feed"

import { portalKeys } from "../api"

/**
 * `/student/notices` (PRD 6.14): the notices addressed to the signed-in
 * guardian or student, for all their children together. One opens in a
 * sheet (`?notice=`) with its files, and is then read.
 */
export function PortalNotices() {
  const t = useTranslations("portal.notices")
  const queryClient = useQueryClient()

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </header>
      <NoticeFeed
        // Each child's home lists the latest notices, read or not.
        onRead={() =>
          void queryClient.invalidateQueries({ queryKey: portalKeys.children })
        }
      />
    </div>
  )
}
