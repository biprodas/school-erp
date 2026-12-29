"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { DeliveryLogEntryDto } from "~/api/generated/model"
import { useCommunicationLog } from "~/api/generated/tenant-notifications"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import {
  SearchFilter,
  SelectFilter,
} from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { KINDS } from "../templates"

const CHANNELS = ["in_app", "email"] as const
const STATUSES = ["queued", "sent", "failed"] as const

const STATUS_TONES = {
  queued: "outline",
  sent: "secondary",
  failed: "destructive",
} as const

/** Emails still waiting are looked at again this often. */
const QUEUED_REFRESH_MS = 5000

const col = columnHelper<DeliveryLogEntryDto>()

function DeliveryStatusBadge({
  status,
}: {
  status: DeliveryLogEntryDto["status"]
}) {
  const t = useTranslations("communication.log.statuses")
  return <Badge variant={STATUS_TONES[status]}>{t(status)}</Badge>
}

/**
 * `/app/communication/log` (PRD 6.13): every notification sent, newest
 * first, by person, channel, status, kind and day. A message opens in a
 * sheet with its text and, when it failed, the reason.
 */
export function DeliveryLog() {
  const t = useTranslations("communication.log")
  const td = useTranslations("dataTable")
  const f = useSchoolFormat()
  const mayRead = allows(usePermissions(), { permission: "communication:read" })
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useListParams({
    q: parseAsString,
    channel: parseAsStringLiteral(CHANNELS),
    status: parseAsStringLiteral(STATUSES),
    about: parseAsStringLiteral(KINDS),
    from: parseAsString,
    to: parseAsString,
  })
  const { q, channel, status, about, from, to } = list.filters
  const query = useCommunicationLog(
    {
      page: list.page,
      limit: list.pageSize,
      ...(q && { q }),
      ...(channel && { channel }),
      ...(status && { status }),
      ...(about && { templateKey: about }),
      ...(from && { from }),
      ...(to && { to }),
    },
    {
      query: {
        placeholderData: keepPreviousData,
        enabled: mayRead,
        staleTime: 0,
        refetchInterval: ({ state }) =>
          state.data?.items.some((entry) => entry.status === "queued")
            ? QUEUED_REFRESH_MS
            : false,
      },
    }
  )

  if (!mayRead) return <NoAccess />

  const columns = [
    col.accessor("subject", {
      header: t("subject"),
      enableHiding: false,
      cell: ({ row, getValue }) => (
        <Button
          variant="link"
          className="h-auto max-w-sm min-w-0 shrink p-0 text-left font-medium break-words whitespace-normal"
          onClick={() => setOpenId(row.original.id)}
        >
          {getValue()}
        </Button>
      ),
    }),
    col.accessor("recipientName", {
      header: t("recipient"),
      cell: ({ row: { original: entry } }) => (
        <span className="flex max-w-xs min-w-0 flex-col whitespace-normal">
          <span className="break-words">
            {entry.recipientName ?? t("unknownRecipient")}
          </span>
          {entry.address && (
            <span className="text-sm break-all text-muted-foreground">
              {entry.address}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("channel", {
      header: t("channel"),
      cell: ({ getValue }) => t(`channels.${getValue()}`),
    }),
    col.accessor("templateKey", {
      header: t("about"),
      cell: ({ getValue }) => t(`kinds.${getValue()}`),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <DeliveryStatusBadge status={getValue()} />,
    }),
    col.accessor("createdAt", {
      header: t("created"),
      cell: ({ getValue }) => f.dateTime(getValue()),
    }),
  ]

  return (
    <>
      <DataTable
        caption={t("caption")}
        columns={columns}
        data={query.data}
        getRowId={(row) => row.id}
        paging={list}
        isPending={query.isPending}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error}
        onRetry={() => void query.refetch()}
        filtered={list.filtered}
        onClearFilters={list.clearFilters}
        onRowClick={(row) => setOpenId(row.id)}
        empty={{ title: t("emptyTitle"), description: t("emptyDescription") }}
        toolbar={
          <>
            <SearchFilter
              value={q}
              onChange={(value) =>
                list.setFilter("q", value, { replace: true })
              }
              label={t("search")}
              placeholder={t("search")}
            />
            <SelectFilter
              label={t("status")}
              allLabel={td("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <SelectFilter
              label={t("channel")}
              allLabel={td("all")}
              value={channel}
              onChange={(value) => list.setFilter("channel", value)}
              options={CHANNELS.map((value) => ({
                value,
                label: t(`channels.${value}`),
              }))}
            />
            <SelectFilter
              label={t("about")}
              allLabel={td("all")}
              value={about}
              onChange={(value) => list.setFilter("about", value)}
              options={KINDS.map((value) => ({
                value,
                label: t(`kinds.${value}`),
              }))}
            />
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label
                htmlFor="log-from"
                className="text-xs text-muted-foreground"
              >
                {t("from")}
              </Label>
              <Input
                id="log-from"
                type="date"
                value={from ?? ""}
                max={to ?? undefined}
                onChange={(event) =>
                  list.setFilter("from", event.target.value || null)
                }
              />
            </div>
            <div className="flex w-full flex-col gap-1.5 sm:w-40">
              <Label htmlFor="log-to" className="text-xs text-muted-foreground">
                {t("to")}
              </Label>
              <Input
                id="log-to"
                type="date"
                value={to ?? ""}
                min={from ?? undefined}
                onChange={(event) =>
                  list.setFilter("to", event.target.value || null)
                }
              />
            </div>
          </>
        }
      />
      <MessageSheet
        entry={query.data?.items.find((entry) => entry.id === openId)}
        onClose={() => setOpenId(null)}
      />
    </>
  )
}

/** One message as it was sent. */
function MessageSheet({
  entry,
  onClose,
}: {
  entry: DeliveryLogEntryDto | undefined
  onClose: () => void
}) {
  const t = useTranslations("communication.log")
  const f = useSchoolFormat()

  return (
    <Sheet
      open={entry !== undefined}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {entry && (
          <>
            <SheetHeader>
              <SheetTitle className="pr-6 break-words">
                {entry.subject}
              </SheetTitle>
              <SheetDescription>
                {t(`kinds.${entry.templateKey}`)}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6">
              {entry.error && (
                <div
                  role="alert"
                  className="flex flex-col gap-1 rounded-lg border border-destructive/40 p-3 text-sm"
                >
                  <p className="font-medium text-destructive">
                    {entry.status === "failed"
                      ? t("failedTitle")
                      : t("retryTitle")}
                  </p>
                  <p className="text-muted-foreground">{t("reason")}</p>
                  <p className="break-words" lang="en">
                    {entry.error}
                  </p>
                </div>
              )}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div className="col-span-2">
                  <dt className="text-muted-foreground">{t("recipient")}</dt>
                  <dd className="break-words">
                    {entry.recipientName ?? t("unknownRecipient")}
                    {entry.address && (
                      <span className="block break-all">{entry.address}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("channel")}</dt>
                  <dd>{t(`channels.${entry.channel}`)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("status")}</dt>
                  <dd>
                    <DeliveryStatusBadge status={entry.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("created")}</dt>
                  <dd>{f.dateTime(entry.createdAt)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("sentAt")}</dt>
                  <dd>
                    {entry.sentAt ? f.dateTime(entry.sentAt) : t("notSent")}
                  </dd>
                </div>
                {entry.attempts > 1 && (
                  <div>
                    <dt className="text-muted-foreground">{t("tries")}</dt>
                    <dd>{f.number(entry.attempts)}</dd>
                  </div>
                )}
              </dl>
              <section className="flex flex-col gap-1.5 text-sm">
                <h3 className="font-medium">{t("text")}</h3>
                {entry.body ? (
                  <p className="leading-relaxed break-words whitespace-pre-line">
                    {entry.body}
                  </p>
                ) : (
                  <p className="text-muted-foreground">{t("noText")}</p>
                )}
              </section>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
