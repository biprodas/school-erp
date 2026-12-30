"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import {
  noticeAttachment,
  noticeRead,
  useNoticeFindOne,
} from "~/api/generated/tenant-notices"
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

import { NoticeAttachments } from "./notice-parts"

/** One notice to read; opening it marks it read. */
export function NoticeSheet({
  id,
  onClose,
  onRead,
}: {
  id: string | null
  onClose: () => void
  onRead?: () => void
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
    onSuccess: (_, noticeId) => {
      onRead?.()
      return invalidateApi(
        queryClient,
        "/api/notices/feed",
        `/api/notices/${noticeId}`,
        // Reading it also clears its notification from the bell.
        "/api/notifications"
      )
    },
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
