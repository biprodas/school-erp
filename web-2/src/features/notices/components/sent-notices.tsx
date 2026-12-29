"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { GlobeIcon, PinIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { ManagedNoticeDto } from "~/api/generated/model"
import {
  noticeManagedAttachment,
  noticeRemove,
  useNoticeDetails,
  useNoticeFindAll,
  useNoticeReads,
} from "~/api/generated/tenant-notices"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import {
  SearchFilter,
  SelectFilter,
} from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { Button } from "~/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { lastDayOf } from "../schemas"
import {
  NoticeAttachments,
  NoticeStatusBadge,
  useAudienceLabel,
} from "./notice-parts"

const STATUSES = ["live", "scheduled", "expired"] as const

const col = columnHelper<ManagedNoticeDto>()

/** The notices sent, scheduled and expired, newest first. */
export function SentNotices({
  onEdit,
}: {
  onEdit: (notice: ManagedNoticeDto) => void
}) {
  const t = useTranslations("notices")
  const td = useTranslations("dataTable")
  const f = useSchoolFormat()
  const audienceLabel = useAudienceLabel()
  const list = useListParams({
    q: parseAsString,
    status: parseAsStringLiteral(STATUSES),
  })
  const [openId, setOpenId] = useQueryState(
    "notice",
    parseAsString.withOptions({ history: "push", scroll: false })
  )
  const query = useNoticeFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(list.filters.q && { q: list.filters.q }),
      ...(list.filters.status && { status: list.filters.status }),
    },
    // Scheduled ones go out on their own.
    { query: { placeholderData: keepPreviousData, staleTime: 0 } }
  )

  const columns = [
    col.accessor("title", {
      header: t("noticeTitle"),
      enableHiding: false,
      cell: ({ row: { original: notice } }) => (
        <span className="flex max-w-sm items-center gap-2">
          <Button
            variant="link"
            className="h-auto min-w-0 shrink p-0 text-left font-medium break-words whitespace-normal"
            onClick={() => void setOpenId(notice.id)}
          >
            {notice.title}
          </Button>
          {notice.pinned && (
            <PinIcon
              role="img"
              aria-label={t("pinned")}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          )}
          {notice.isPublic && (
            <GlobeIcon
              role="img"
              aria-label={t("onHomePage")}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          )}
        </span>
      ),
    }),
    col.display({
      id: "audience",
      header: t("audience"),
      cell: ({ row }) => (
        <span className="block max-w-xs break-words whitespace-normal">
          {audienceLabel(row.original)}
        </span>
      ),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <NoticeStatusBadge status={getValue()} />,
    }),
    col.accessor("publishAt", {
      header: t("published"),
      cell: ({ getValue }) => f.dateTime(getValue()),
    }),
    col.accessor("authorName", {
      header: t("author"),
      cell: ({ getValue }) => getValue() ?? "–",
    }),
  ]

  return (
    <>
      <DataTable
        caption={t("views.sent")}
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
        onRowClick={(row) => void setOpenId(row.id)}
        empty={{ title: t("sentEmpty"), description: t("sentEmptyHint") }}
        toolbar={
          <>
            <SearchFilter
              value={list.filters.q}
              onChange={(value) =>
                list.setFilter("q", value, { replace: true })
              }
              label={t("search")}
              placeholder={t("search")}
            />
            <SelectFilter
              label={t("status")}
              allLabel={td("all")}
              value={list.filters.status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
          </>
        }
      />
      <SentNoticeSheet
        id={openId}
        onClose={() => void setOpenId(null)}
        onEdit={(notice) => {
          void setOpenId(null)
          onEdit(notice)
        }}
      />
    </>
  )
}

/** One notice as its writers see it: whom it reaches and who read it. */
function SentNoticeSheet({
  id,
  onClose,
  onEdit,
}: {
  id: string | null
  onClose: () => void
  onEdit: (notice: ManagedNoticeDto) => void
}) {
  const t = useTranslations("notices")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const audienceLabel = useAudienceLabel()
  const queryClient = useQueryClient()
  const query = useNoticeDetails(id ?? "", {
    query: { enabled: id !== null, staleTime: 0 },
  })
  const notice = id === null ? undefined : query.data
  const [deleting, setDeleting] = useState(false)
  const remove = useMutation({
    mutationFn: (noticeId: string) => noticeRemove(noticeId),
    onSuccess: async () => {
      setDeleting(false)
      onClose()
      await invalidateApi(queryClient, "/api/notices")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
    },
  })

  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="pr-6 break-words">
            {notice?.title ?? t("notice")}
          </SheetTitle>
          <SheetDescription>
            {notice
              ? t("for", { audience: audienceLabel(notice) })
              : query.isError
                ? null
                : t("loading")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4">
          {query.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(query.error))}
            </p>
          ) : !notice ? (
            <Skeleton className="h-48" />
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">{t("status")}</dt>
                  <dd>
                    <NoticeStatusBadge status={notice.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {notice.status === "scheduled"
                      ? t("goesOut")
                      : t("published")}
                  </dt>
                  <dd>{f.dateTime(notice.publishAt)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("until")}</dt>
                  <dd>
                    {notice.expiresAt
                      ? f.date(lastDayOf(notice.expiresAt, f.timeZone))
                      : t("noEnd")}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{t("author")}</dt>
                  <dd>{notice.authorName ?? "–"}</dd>
                </div>
              </dl>
              {(notice.pinned || notice.isPublic) && (
                <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                  {notice.pinned && (
                    <li className="flex items-center gap-2">
                      <PinIcon aria-hidden className="size-4" />
                      {t("pinned")}
                    </li>
                  )}
                  {notice.isPublic && (
                    <li className="flex items-center gap-2">
                      <GlobeIcon aria-hidden className="size-4" />
                      {t("onHomePage")}
                    </li>
                  )}
                </ul>
              )}
              <p className="text-sm leading-relaxed break-words whitespace-pre-line">
                {notice.body}
              </p>
              <NoticeAttachments
                files={notice.attachments}
                linkTo={(fileId) => noticeManagedAttachment(notice.id, fileId)}
              />
              <Reads notice={notice} />
            </>
          )}
        </div>
        {notice?.canEdit && (
          <SheetFooter className="flex-row justify-end">
            <Button
              variant="outline"
              onClick={() => {
                remove.reset()
                setDeleting(true)
              }}
            >
              {t("delete")}
            </Button>
            <Button onClick={() => onEdit(notice)}>{t("edit")}</Button>
          </SheetFooter>
        )}
      </SheetContent>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle")}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => remove.mutate(id!)}
      />
    </Sheet>
  )
}

/** Names listed per tab; a notice to everyone can reach thousands. */
const MAX_NAMES = 200

/** How many of the people it reaches have read it, and which. */
function Reads({ notice }: { notice: ManagedNoticeDto }) {
  const t = useTranslations("notices")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const query = useNoticeReads(notice.id, { query: { staleTime: 0 } })
  const reads = query.data

  return (
    <section aria-labelledby="notice-reads" className="flex flex-col gap-3">
      <h3 id="notice-reads" className="text-sm font-medium">
        {t("reads")}
      </h3>
      {query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : !reads ? (
        <Skeleton className="h-16" />
      ) : notice.status === "scheduled" ? (
        <p className="text-sm text-muted-foreground">
          {t("willReach", { count: reads.audience })}
        </p>
      ) : reads.audience === 0 ? (
        <p className="text-sm text-muted-foreground">{t("reachesNobody")}</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <p className="text-sm">
              {t("readCount", {
                read: f.number(reads.read),
                total: f.number(reads.audience),
              })}
            </p>
            {/* The sentence above says it; this only shows it. */}
            <div
              aria-hidden
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(reads.read / reads.audience) * 100}%` }}
              />
            </div>
          </div>
          <Tabs defaultValue={reads.read ? "read" : "unread"}>
            <TabsList aria-label={t("reads")}>
              <TabsTrigger value="read">
                {t("readBy", { count: f.number(reads.read) })}
              </TabsTrigger>
              <TabsTrigger value="unread">
                {t("notReadBy", { count: f.number(reads.unread.length) })}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="read">
              <Names
                empty={t("nobodyRead")}
                people={reads.readers.map((r) => ({
                  ...r,
                  note: f.dateTime(r.readAt),
                }))}
              />
            </TabsContent>
            <TabsContent value="unread">
              <Names empty={t("everybodyRead")} people={reads.unread} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </section>
  )
}

function Names({
  people,
  empty,
}: {
  people: { userId: string; name: string; note?: string }[]
  empty: string
}) {
  const t = useTranslations("notices")
  if (!people.length) {
    return <p className="py-2 text-muted-foreground">{empty}</p>
  }
  return (
    <>
      <ul className="flex flex-col divide-y">
        {people.slice(0, MAX_NAMES).map((person) => (
          <li
            key={person.userId}
            className="flex flex-wrap justify-between gap-x-3 py-2"
          >
            <span className="min-w-0 break-words">{person.name}</span>
            {person.note && (
              <span className="text-muted-foreground">{person.note}</span>
            )}
          </li>
        ))}
      </ul>
      {people.length > MAX_NAMES && (
        <p className="py-2 text-muted-foreground">
          {t("morePeople", { count: people.length - MAX_NAMES })}
        </p>
      )}
    </>
  )
}
