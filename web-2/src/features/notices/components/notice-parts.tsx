"use client"

import { useMutation } from "@tanstack/react-query"
import { PaperclipIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import type {
  ManagedNoticeDto,
  NoticeAttachmentDto,
  NoticeStatus,
} from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"
import { useRoleLabel } from "~/features/shell/role-label"
import { apiErrorMessage } from "~/lib/forms/api-errors"

const TONES = {
  scheduled: "outline",
  live: "default",
  expired: "secondary",
} as const

export function NoticeStatusBadge({ status }: { status: NoticeStatus }) {
  const t = useTranslations("notices.statuses")
  return <Badge variant={TONES[status]}>{t(status)}</Badge>
}

/** Names shown before "and 4 more". */
const NAMED = 3

/** Whom a notice is for: "Everyone", "Class 6 A, Class 6 B and 2 more". */
export function useAudienceLabel() {
  const t = useTranslations("notices")
  const roleLabel = useRoleLabel()
  return (notice: Pick<ManagedNoticeDto, "audience" | "audienceTargets">) => {
    const { type, ids } = notice.audience
    if (!ids.length) return t(`audiences.${type}`)
    const names = notice.audienceTargets.map(({ name }) =>
      type === "role" ? roleLabel(name) : name
    )
    if (!names.length) return t("audienceGone")
    const shown = names.slice(0, NAMED).join(", ")
    return names.length > NAMED
      ? t("andMore", { names: shown, count: names.length - NAMED })
      : shown
  }
}

/** The files of a notice; each opens through a link made on demand. */
export function NoticeAttachments({
  files,
  linkTo,
}: {
  files: NoticeAttachmentDto[]
  linkTo: (fileId: string) => Promise<{ url: string }>
}) {
  const t = useTranslations("notices")
  const ta = useTranslations("apiErrors")
  const open = useMutation({
    mutationFn: linkTo,
    onSuccess: ({ url }) => window.open(url, "_blank", "noopener"),
  })
  if (!files.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{t("attachments")}</h3>
      <ul className="flex flex-col items-start gap-1">
        {files.map((file) => (
          <li key={file.fileId} className="max-w-full">
            <button
              type="button"
              onClick={() => open.mutate(file.fileId)}
              disabled={open.isPending}
              className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-md text-left text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <PaperclipIcon aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 break-words">{file.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {open.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(open.error))}
        </p>
      )}
    </section>
  )
}
