"use client"

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId } from "react"

import { Button } from "~/components/ui/button"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import type { PageMeta } from "~/lib/api/envelope"
import { formatNumber } from "~/lib/format"

import type { DataTablePaging } from "./data-table"
import { PAGE_SIZES, type PageSize } from "./use-list-params"

/** "21–40 of 87", the page size, and previous / next page. */
export function DataTablePagination({
  meta,
  paging,
}: {
  meta: PageMeta
  paging: DataTablePaging
}) {
  const t = useTranslations("dataTable")
  // Bangla digits on Bangla pages, as `useSchoolFormat` does.
  const numerals = useLocale() === "bn" ? "bn" : "en"
  const f = { number: (value: number) => formatNumber(value, { numerals }) }
  const sizeId = useId()
  const from = (meta.page - 1) * meta.limit + 1
  const to = Math.min(meta.page * meta.limit, meta.total)
  const lastPage = Math.max(meta.totalPages, 1)

  return (
    <nav
      aria-label={t("pagination")}
      className="flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-muted-foreground" aria-live="polite">
        {t("range", {
          from: f.number(from),
          to: f.number(to),
          total: f.number(meta.total),
        })}
      </p>
      <div className="flex items-center gap-2">
        <label htmlFor={sizeId} className="text-muted-foreground">
          {t("rowsPerPage")}
        </label>
        <NativeSelect
          id={sizeId}
          size="sm"
          className="w-20"
          value={String(paging.pageSize)}
          onChange={(e) =>
            paging.setPageSize(Number(e.target.value) as PageSize)
          }
        >
          {PAGE_SIZES.map((size) => (
            <NativeSelectOption key={size} value={size}>
              {f.number(size)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <span className="px-2 text-muted-foreground tabular-nums">
          {t("pageOf", {
            page: f.number(meta.page),
            pages: f.number(lastPage),
          })}
        </span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t("previousPage")}
          disabled={meta.page <= 1}
          onClick={() => paging.setPage(meta.page - 1)}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={t("nextPage")}
          disabled={meta.page >= lastPage}
          onClick={() => paging.setPage(meta.page + 1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
    </nav>
  )
}
