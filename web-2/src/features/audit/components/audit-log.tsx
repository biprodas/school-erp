"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useState } from "react"

import type { AuditLogEntryDto } from "~/api/generated/model"
import { useAuditLogFindAll } from "~/api/generated/tenant-audit-log"
import { columnHelper, DataTable } from "~/components/data-table/data-table"
import { SearchFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { NoAccess } from "~/components/no-access"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "~/components/ui/native-select"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import {
  ACTION_FILTERS,
  actionKey,
  actionParam,
  ACTIONS,
  AREAS,
} from "../actions"
import { useAuditText } from "../use-audit-text"
import { AuditEntrySheet } from "./audit-entry-sheet"

const col = columnHelper<AuditLogEntryDto>()

/**
 * `/app/admin/audit-log` (PRD 6.3, 6.24): who did what, newest first, by
 * kind of action, person and day. An entry opens with what it changed, and
 * from there to everything that person did or that happened to the record.
 */
export function AuditLog() {
  const t = useTranslations("audit")
  const f = useSchoolFormat()
  const text = useAuditText()
  const mayRead = can(usePermissions(), "audit:read")
  const [openId, setOpenId] = useState<string | null>(null)
  const list = useListParams({
    actor: parseAsString,
    action: parseAsStringLiteral(ACTION_FILTERS),
    from: parseAsString,
    to: parseAsString,
    // Set from an entry: one person, or one record as `type:id`.
    by: parseAsString,
    record: parseAsString,
  })
  const { actor, action, from, to, by, record } = list.filters
  const at = record?.indexOf(":") ?? -1
  const query = useAuditLogFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(actor && { actor }),
      ...(action && { action: actionParam(action) }),
      ...(from && { from }),
      ...(to && { to }),
      ...(by && { actorUserId: by }),
      ...(record &&
        at > 0 && {
          entityType: record.slice(0, at),
          entityId: record.slice(at + 1),
        }),
    },
    {
      query: {
        placeholderData: keepPreviousData,
        enabled: mayRead,
        staleTime: 0,
      },
    }
  )

  if (!mayRead) return <NoAccess />

  const items = query.data?.items ?? []
  const byWhom = items.find((entry) => entry.actorUserId === by)
  const ofWhat = items.find(
    (entry) => `${entry.entityType}:${entry.entityId}` === record
  )

  const columns = [
    col.accessor("action", {
      header: t("action"),
      enableHiding: false,
      cell: ({ row: { original: entry } }) => {
        const entity = text.entity(entry)
        return (
          <span className="flex max-w-md min-w-0 flex-col items-start whitespace-normal">
            <Button
              variant="link"
              className="h-auto min-w-0 shrink p-0 text-left font-medium break-words whitespace-normal"
              onClick={() => setOpenId(entry.id)}
            >
              {text.action(entry.action)}
            </Button>
            {entity && (
              <span className="text-sm font-normal break-words text-muted-foreground">
                {entity}
              </span>
            )}
          </span>
        )
      },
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
                {AREAS.map((area) => (
                  <NativeSelectOptGroup key={area} label={t(`areas.${area}`)}>
                    <NativeSelectOption value={area}>
                      {t("allOf", { area: t(`areas.${area}`) })}
                    </NativeSelectOption>
                    {ACTIONS[area].map((name) => (
                      <NativeSelectOption key={name} value={name}>
                        {t(`actions.${actionKey(name)}` as never)}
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
            {by && (
              <Button
                variant="secondary"
                onClick={() => list.setFilter("by", null)}
              >
                {t("onlyBy", {
                  name: byWhom ? text.actor(byWhom) : t("onePerson"),
                })}
                <XIcon data-icon="inline-end" aria-hidden />
                <span className="sr-only">{t("removeFilter")}</span>
              </Button>
            )}
            {record && (
              <Button
                variant="secondary"
                onClick={() => list.setFilter("record", null)}
              >
                {t("onlyAbout", {
                  name: (ofWhat && text.entity(ofWhat)) ?? t("oneRecord"),
                })}
                <XIcon data-icon="inline-end" aria-hidden />
                <span className="sr-only">{t("removeFilter")}</span>
              </Button>
            )}
          </>
        }
      />
      <AuditEntrySheet
        entry={items.find((entry) => entry.id === openId)}
        onClose={() => setOpenId(null)}
        onShowActor={(id) => {
          setOpenId(null)
          list.clearFilters()
          list.setFilter("by", id)
        }}
        onShowRecord={(id) => {
          setOpenId(null)
          list.clearFilters()
          list.setFilter("record", id)
        }}
      />
    </>
  )
}
