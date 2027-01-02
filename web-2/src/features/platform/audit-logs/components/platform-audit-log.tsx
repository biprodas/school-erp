"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { addDays, format, parseISO } from "date-fns"
import { XIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState, type ReactNode } from "react"

import type { PlatformAuditLogEntryDto } from "~/api/generated/model"
import { usePlatformAuditLogFindAll } from "~/api/generated/platform-audit-log"
import { AuditChanges } from "~/components/audit/audit-changes"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import { SearchFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "~/components/ui/native-select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { fromLocalInput } from "~/lib/format"
import { describeUserAgent } from "~/lib/user-agent"

import { useConsoleFormat } from "../../use-console-format"
import {
  actionParam,
  PLATFORM_ACTION_FILTERS,
  PLATFORM_ACTIONS,
  PLATFORM_AREAS,
} from "../actions"
import { usePlatformAuditText } from "../use-platform-audit-text"

const col = columnHelper<PlatformAuditLogEntryDto>()

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** The instants a day starts and ends, in Dhaka, as the API takes them. */
export const startOf = (day: string) => fromLocalInput(`${day}T00:00`)
export const endOf = (day: string) =>
  startOf(format(addDays(parseISO(day), 1), "yyyy-MM-dd"))

/** What was acted on, unless it is the school shown anyway. */
const entityOf = (entry: PlatformAuditLogEntryDto) =>
  entry.entityType === "organization"
    ? (entry.orgName ?? entry.entityName)
    : entry.entityName

/**
 * `/audit-log` (PRD 6.1): what platform staff did and who signed in to the
 * platform, newest first. `?school=` keeps to one school's rows.
 */
export function PlatformAuditLogView() {
  const t = useTranslations("audit")
  const ta = useTranslations("admin.audit")
  const f = useConsoleFormat()
  const text = usePlatformAuditText()
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useListParams({
    actor: parseAsString,
    action: parseAsStringLiteral(PLATFORM_ACTION_FILTERS),
    from: parseAsString,
    to: parseAsString,
    school: parseAsString,
    by: parseAsString,
  })
  const { actor, action, from, to, school, by } = list.filters
  const query = usePlatformAuditLogFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(actor && { actor }),
      ...(action && { action: actionParam(action) }),
      ...(from && DAY.test(from) && { from: startOf(from) }),
      ...(to && DAY.test(to) && { to: endOf(to) }),
      ...(school && { orgId: school }),
      ...(by && { actorUserId: by }),
    },
    { query: { placeholderData: keepPreviousData, staleTime: 0 } }
  )
  const items = query.data?.items ?? []
  const schoolName = items.find((entry) => entry.orgId === school)?.orgName
  const byWhom = items.find((entry) => entry.actorUserId === by)

  const show = (filter: "by" | "school", id: string) => {
    setOpenId(null)
    void list.clearFilters()
    void list.setFilter(filter, id)
  }

  const columns = [
    col.accessor("action", {
      header: t("action"),
      enableHiding: false,
      cell: ({ row: { original: entry } }) => (
        <span className="flex max-w-md min-w-0 flex-col items-start whitespace-normal">
          <Button
            variant="link"
            className="h-auto min-w-0 shrink p-0 text-left font-medium break-words whitespace-normal"
            onClick={() => setOpenId(entry.id)}
          >
            {text.action(entry.action)}
          </Button>
          {entityOf(entry) && (
            <span className="text-sm font-normal break-words text-muted-foreground">
              {entityOf(entry)}
            </span>
          )}
        </span>
      ),
    }),
    col.accessor("actorName", {
      header: t("actor"),
      cell: ({ row }) => (
        <span className="break-words whitespace-normal">
          {text.actor(row.original)}
        </span>
      ),
    }),
    col.accessor("createdAt", {
      header: t("when"),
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
              value={actor}
              onChange={(value) =>
                list.setFilter("actor", value, { replace: true })
              }
              label={t("search")}
              placeholder={t("search")}
            />
            <div className="flex w-full flex-col gap-1.5 sm:w-64">
              <Label
                htmlFor="audit-action"
                className="text-xs text-muted-foreground"
              >
                {t("action")}
              </Label>
              <NativeSelect
                id="audit-action"
                className="w-full"
                value={action ?? ""}
                onChange={(event) =>
                  list.setFilter("action", event.target.value || null)
                }
              >
                <NativeSelectOption value="">{t("all")}</NativeSelectOption>
                {PLATFORM_AREAS.map((area) => (
                  <NativeSelectOptGroup key={area} label={ta(`areas.${area}`)}>
                    <NativeSelectOption value={area}>
                      {t("allOf", { area: ta(`areas.${area}`) })}
                    </NativeSelectOption>
                    {PLATFORM_ACTIONS[area].map((name) => (
                      <NativeSelectOption key={name} value={name}>
                        {text.action(name)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelectOptGroup>
                ))}
              </NativeSelect>
            </div>
            {(["from", "to"] as const).map((side) => (
              <div key={side} className="flex w-full flex-col gap-1.5 sm:w-40">
                <Label
                  htmlFor={`audit-${side}`}
                  className="text-xs text-muted-foreground"
                >
                  {t(side)}
                </Label>
                <Input
                  id={`audit-${side}`}
                  type="date"
                  value={(side === "from" ? from : to) ?? ""}
                  max={side === "from" ? (to ?? undefined) : undefined}
                  min={side === "to" ? (from ?? undefined) : undefined}
                  onChange={(event) =>
                    list.setFilter(side, event.target.value || null)
                  }
                />
              </div>
            ))}
            {school && (
              <ActiveFilter onRemove={() => list.setFilter("school", null)}>
                {t("onlyAbout", { name: schoolName ?? ta("oneSchool") })}
              </ActiveFilter>
            )}
            {by && (
              <ActiveFilter onRemove={() => list.setFilter("by", null)}>
                {t("onlyBy", {
                  name: byWhom ? text.actor(byWhom) : t("onePerson"),
                })}
              </ActiveFilter>
            )}
          </>
        }
      />
      <EntrySheet
        entry={items.find((entry) => entry.id === openId)}
        onClose={() => setOpenId(null)}
        onShow={show}
      />
    </>
  )
}

/** A filter set from an entry or a link; clicking it takes it off. */
function ActiveFilter({
  onRemove,
  children,
}: {
  onRemove: () => void
  children: ReactNode
}) {
  const t = useTranslations("audit")
  return (
    <Button variant="secondary" onClick={onRemove}>
      {children}
      <XIcon data-icon="inline-end" aria-hidden />
      <span className="sr-only">{t("removeFilter")}</span>
    </Button>
  )
}

/** One entry: who, when, from where, which school, and what changed. */
function EntrySheet({
  entry,
  onClose,
  onShow,
}: {
  entry: PlatformAuditLogEntryDto | undefined
  onClose: () => void
  onShow: (filter: "by" | "school", id: string) => void
}) {
  const t = useTranslations("audit")
  const ta = useTranslations("admin.audit")
  const f = useConsoleFormat()
  const text = usePlatformAuditText()
  const { browser, os } = describeUserAgent(entry?.userAgent)
  const device = [browser, os].filter(Boolean).join(" · ")

  return (
    <Sheet
      open={entry !== undefined}
      onOpenChange={(open) => !open && onClose()}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {entry && (
          <>
            <SheetHeader>
              <SheetTitle className="pr-6 break-words">
                {text.action(entry.action)}
              </SheetTitle>
              <SheetDescription>{f.dateTime(entry.createdAt)}</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6 text-sm">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Item label={t("actor")}>{text.actor(entry)}</Item>
                {entry.orgId && (
                  <Item label={ta("school")}>
                    {entry.orgName ? (
                      <Link
                        href={`/schools/${entry.orgId}`}
                        className="underline underline-offset-4"
                      >
                        {entry.orgName}
                      </Link>
                    ) : (
                      (entry.entityType === "organization" &&
                        entry.entityName) ||
                      t("unknownRecord")
                    )}
                  </Item>
                )}
                {entry.entityType !== "organization" && entry.entityName && (
                  <Item label={t("record")}>{entry.entityName}</Item>
                )}
                {device && <Item label={t("device")}>{device}</Item>}
                {entry.ip && <Item label={t("ip")}>{entry.ip}</Item>}
              </dl>
              <AuditChanges
                before={entry.before}
                after={entry.after}
                field={text.field}
                value={(raw, key) => text.value(raw, key, entry.names)}
              />
              <div className="flex flex-wrap gap-2">
                {entry.actorUserId && (
                  <Button
                    variant="outline"
                    onClick={() => onShow("by", entry.actorUserId!)}
                  >
                    {t("showActor")}
                  </Button>
                )}
                {entry.orgId && (
                  <Button
                    variant="outline"
                    onClick={() => onShow("school", entry.orgId!)}
                  >
                    {ta("showSchool")}
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}
