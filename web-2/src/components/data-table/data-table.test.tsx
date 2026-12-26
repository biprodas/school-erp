import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { parseAsStringLiteral } from "nuqs"
import {
  withNuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from "nuqs/adapters/testing"
import { describe, expect, it, vi } from "vitest"

import en from "../../../messages/en.json"
import { ApiError } from "~/lib/api/errors"

import { columnHelper, DataTable, type DataTableColumn } from "./data-table"
import { SelectFilter } from "./data-table-filters"
import { useListParams } from "./use-list-params"

interface Item {
  id: string
  name: string
  code: string
}

const col = columnHelper<Item>()
const columns = [
  col.accessor("name", { header: "Name" }),
  col.accessor("code", { header: "Code" }),
] satisfies DataTableColumn<Item>[]

const page = (items: Item[], meta = {}) => ({
  items,
  meta: { page: 1, limit: 20, total: items.length, totalPages: 1, ...meta },
})

const STATUSES = ["active", "inactive"] as const

/** A list page the way features build one: URL params, filter, table. */
function List(props: Partial<Parameters<typeof DataTable<Item>>[0]>) {
  const list = useListParams({ status: parseAsStringLiteral(STATUSES) })
  return (
    <DataTable
      caption="Items"
      columns={columns}
      data={undefined}
      getRowId={(row) => row.id}
      paging={list}
      filtered={list.filtered}
      onClearFilters={list.clearFilters}
      empty={{ title: "No items yet" }}
      toolbar={
        <SelectFilter
          label="Status"
          allLabel="All"
          value={list.filters.status}
          onChange={(value) => list.setFilter("status", value)}
          options={STATUSES.map((value) => ({ value, label: value }))}
        />
      }
      {...props}
    />
  )
}

function renderList(
  props: Partial<Parameters<typeof DataTable<Item>>[0]> = {},
  searchParams = ""
) {
  const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()
  const Nuqs = withNuqsTestingAdapter({ searchParams, onUrlUpdate })
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <Nuqs>
        <List {...props} />
      </Nuqs>
    </NextIntlClientProvider>
  )
  return { onUrlUpdate, lastQuery: () => onUrlUpdate.mock.calls.at(-1)?.[0] }
}

describe("DataTable", () => {
  it("shows the rows as a table and as cards, with the range", () => {
    renderList({
      data: page([{ id: "1", name: "Science", code: "SCI" }], {
        total: 21,
        totalPages: 2,
      }),
    })

    const table = screen.getByRole("table", { name: "Items" })
    expect(table).toHaveTextContent("Science")
    expect(screen.getByRole("list", { name: "Items" })).toHaveTextContent("SCI")
    expect(screen.getByText("1–20 of 21")).toBeInTheDocument()
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument()
  })

  it("moves to the next page and changes the page size in the URL", async () => {
    const { lastQuery } = renderList({
      data: page([{ id: "1", name: "Science", code: "SCI" }], {
        total: 45,
        totalPages: 3,
      }),
    })

    await userEvent.click(screen.getByRole("button", { name: "Next page" }))
    expect(lastQuery()?.queryString).toBe("?page=2")

    await userEvent.selectOptions(screen.getByLabelText("Rows"), "50")
    expect(lastQuery()?.queryString).toBe("?limit=50")
  })

  it("resets to page 1 when a filter changes", async () => {
    const { lastQuery } = renderList(
      { data: page([{ id: "1", name: "Science", code: "SCI" }]) },
      "?page=3"
    )

    await userEvent.selectOptions(screen.getByLabelText("Status"), "inactive")
    expect(lastQuery()?.queryString).toBe("?status=inactive")
  })

  it("tells an empty list from one with no matches", () => {
    renderList({ data: page([]) })
    expect(screen.getByText("No items yet")).toBeInTheDocument()
  })

  it("offers to clear filters when nothing matches", async () => {
    const { lastQuery } = renderList({ data: page([]) }, "?status=inactive")

    expect(
      screen.getByText("Nothing matches these filters")
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }))
    expect(lastQuery()?.queryString).toBe("")
  })

  it("shows skeletons while the first page loads", () => {
    renderList({ isPending: true })
    expect(
      screen.getByRole("status", { name: "Loading the list" })
    ).toBeInTheDocument()
  })

  it("offers a retry when the list fails", async () => {
    const onRetry = vi.fn()
    renderList({ error: new Error("boom"), onRetry })

    expect(screen.getByText("The list didn't load")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it("says the list is off limits on 403", () => {
    renderList({
      error: new ApiError({ status: 403, code: "FORBIDDEN", messages: [] }),
    })
    expect(screen.getByText("You can't see this list")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
  })
})
