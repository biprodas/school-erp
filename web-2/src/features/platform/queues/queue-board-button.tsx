"use client"

import { useMutation } from "@tanstack/react-query"
import { ExternalLinkIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import { queueBoardTicket } from "~/api/generated/platform-queues"
import { Button } from "~/components/ui/button"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/**
 * Opens the job dashboard (Bull Board) in a new tab with a one-time link.
 * The backend serves it on its own address, where its cookie lives, not
 * through this app's `/api`.
 */
export function QueueBoardButton({
  apiOrigin,
}: {
  /** The backend as the browser reaches it. */
  apiOrigin: string
}) {
  const t = useTranslations("admin.queues")
  const ta = useTranslations("apiErrors")
  const open = useMutation({
    mutationFn: async (tab: Window | null) => {
      try {
        const { url } = await queueBoardTicket()
        const target = new URL(url, apiOrigin).href
        if (tab) {
          tab.opener = null
          tab.location.replace(target)
        } else {
          // The browser refused a new tab.
          window.location.assign(target)
        }
      } catch (error) {
        tab?.close()
        throw error
      }
    },
  })

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="outline"
        disabled={open.isPending}
        // The tab opens with the click itself, or browsers block it.
        onClick={() => open.mutate(window.open("about:blank", "_blank"))}
      >
        {t("open")}
        <ExternalLinkIcon data-icon="inline-end" aria-hidden />
      </Button>
      {open.error && (
        <p role="alert" className="text-sm text-destructive">
          {isApiError(open.error) && open.error.code === "QUEUE_BOARD_DISABLED"
            ? t("disabled")
            : ta(apiErrorMessage(open.error))}
        </p>
      )}
    </div>
  )
}
