"use client"

import {
  columnVisibilityFeature,
  createColumnHelper,
  FlexRender,
  tableFeatures,
  useTable,
  type ColumnDef,
  type Header,
  type Row,
  type RowData,
} from "@tanstack/react-table"
import {
  AlertCircleIcon,
  Columns3Icon,
  FilterXIcon,
  InboxIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { NoAccess } from "~/components/no-access"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import type { Page } from "~/lib/api/envelope"
import { isApiError } from "~/lib/api/errors"
import { cn } from "~/lib/utils"

import { DataTablePagination } from "./data-table-pagination"
import type { PageSize } from "./use-list-params"

/** The table features every list uses (sorting comes with backend support). */
export const dataTableFeatures = tableFeatures({ columnVisibilityFeature })
type Features = typeof dataTableFeatures

// Columns of one list hold different value types, hence `any` (TanStack's own
// advice for arrays of column definitions).
export type DataTableColumn<TData extends RowData> = ColumnDef<
  Features,
  TData,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any
>

/** Typed column definitions: `const col = columnHelper<Department>()`. */
export const columnHelper = <TData extends RowData>() =>
  createColumnHelper<Features, TData>()

/** The part of `useListParams` the table drives. */
export interface DataTablePaging {
  page: number
  pageSize: PageSize
  setPage: (page: number) => void
  setPageSize: (size: PageSize) => void
}

export interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[]
  /** The current page (`{ items, meta }`); undefined while it first loads. */
  data: Page<TData> | undefined
  paging: DataTablePaging
  getRowId: (row: TData) => string
  /** Describes the table for screen readers (visually hidden). */
  caption: string
  isPending?: boolean
  /** True while another page loads over the shown one. */
  isPlaceholderData?: boolean
  error?: unknown
  onRetry?: () => void
  /** Any filter is set: an empty page means "no matches", not "none yet". */
  filtered?: boolean
  onClearFilters?: () => void
  /** Shown when there are no rows and no filter (title, text, an action). */
  empty: { title: string; description?: string; action?: ReactNode }
  /** Filters and actions above the table. */
  toolbar?: ReactNode
  /** Opens a row (detail page or sheet); rows are links or buttons inside. */
  onRowClick?: (row: TData) => void
}

/**
 * A server-paginated list (doc/frontend-feature-plan.md, F0): a table from
 * `md` up and a card per row below it, with loading, error, empty and
 * "no matches" states and a pager bound to the URL (`useListParams`).
 */
export function DataTable<TData extends RowData>({
  columns,
  data,
  paging,
  getRowId,
  caption,
  isPending,
  isPlaceholderData,
  error,
  onRetry,
  filtered,
  onClearFilters,
  empty,
  toolbar,
  onRowClick,
}: DataTableProps<TData>) {
  const t = useTranslations("dataTable")
  const [columnVisibility, setColumnVisibility] = useState({})
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: data?.items ?? [],
    getRowId: (row) => getRowId(row),
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
  })

  const headers = table.getHeaderGroups()[0]?.headers ?? []
  const rows = table.getRowModel().rows
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide())

  let body: ReactNode
  if (error && !data) {
    body = <ErrorState error={error} onRetry={onRetry} />
  } else if (isPending && !data) {
    body = <LoadingState columns={headers.length} />
  } else if (rows.length === 0) {
    body = filtered ? (
      <StateBox
        icon={<FilterXIcon />}
        title={t("noMatches")}
        description={t("noMatchesHint")}
        action={
          onClearFilters && (
            <Button variant="outline" onClick={onClearFilters}>
              {t("clearFilters")}
            </Button>
          )
        }
      />
    ) : (
      <StateBox
        icon={<InboxIcon />}
        title={empty.title}
        description={empty.description}
        action={empty.action}
      />
    )
  } else {
    body = (
      <div
        className={cn(
          "transition-opacity",
          isPlaceholderData && "pointer-events-none opacity-60"
        )}
        aria-busy={isPlaceholderData || undefined}
      >
        <div className="hidden md:block">
          <Table>
            <TableCaption className="sr-only">{caption}</TableCaption>
            <TableHeader>
              <TableRow>
                {headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : (
                      <FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(onRowClick && "cursor-pointer")}
                  onClick={onRowClick && (() => onRowClick(row.original))}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
          {rows.map((row) => (
            <RowCard
              key={row.id}
              row={row}
              headers={headers}
              onClick={onRowClick && (() => onRowClick(row.original))}
            />
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {(toolbar || hideable.length > 0) && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-1 flex-wrap items-end gap-2">{toolbar}</div>
          {hideable.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" className="hidden md:inline-flex" />
                }
              >
                <Columns3Icon data-icon="inline-start" />
                {t("columns")}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t("showColumns")}</DropdownMenuLabel>
                  {hideable.map((column) => {
                    const header = headers.find(
                      (h) => h.column.id === column.id
                    )
                    return (
                      <DropdownMenuCheckboxItem
                        key={column.id}
                        checked={column.getIsVisible()}
                        onCheckedChange={(checked) =>
                          column.toggleVisibility(checked)
                        }
                      >
                        {header ? <FlexRender header={header} /> : column.id}
                      </DropdownMenuCheckboxItem>
                    )
                  })}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
      {body}
      {data && data.meta.total > 0 && (
        <DataTablePagination meta={data.meta} paging={paging} />
      )}
    </div>
  )
}

/** One row below `md`: each visible column as a label and its value. */
function RowCard<TData extends RowData>({
  row,
  headers,
  onClick,
}: {
  row: Row<Features, TData>
  headers: Header<Features, TData, unknown>[]
  onClick?: () => void
}) {
  const [first, ...rest] = row.getVisibleCells()
  return (
    <li
      className={cn(
        "rounded-xl border bg-card p-4 text-sm shadow-xs",
        onClick && "cursor-pointer"
      )}
      onClick={onClick}
    >
      {first && (
        <div className="mb-2 font-medium">
          <FlexRender cell={first} />
        </div>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rest.map((cell) => {
          const header = headers.find((h) => h.column.id === cell.column.id)
          return (
            <div key={cell.id} className="contents">
              <dt className="text-muted-foreground">
                {header && <FlexRender header={header} />}
              </dt>
              <dd className="min-w-0 break-words">
                <FlexRender cell={cell} />
              </dd>
            </div>
          )
        })}
      </dl>
    </li>
  )
}

function LoadingState({ columns }: { columns: number }) {
  const t = useTranslations("dataTable")
  return (
    <div
      role="status"
      aria-label={t("loading")}
      className="flex flex-col gap-2"
    >
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex gap-4">
          {Array.from({ length: Math.max(columns, 1) }, (_, j) => (
            <Skeleton key={j} className="h-8 flex-1" />
          ))}
        </div>
      ))}
    </div>
  )
}

function ErrorState({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTranslations("dataTable")
  if (isApiError(error) && error.status === 403) {
    return (
      <NoAccess
        reason={error.code === "MODULE_NOT_IN_PLAN" ? "plan" : "permission"}
      />
    )
  }
  return (
    <StateBox
      icon={<AlertCircleIcon />}
      title={t("loadFailed")}
      description={t("loadFailedHint")}
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {t("retry")}
          </Button>
        )
      }
    />
  )
}

function StateBox({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">{icon}</EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}
