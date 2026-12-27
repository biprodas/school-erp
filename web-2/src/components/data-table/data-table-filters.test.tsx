import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { parseAsString } from "nuqs"
import {
  withNuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from "nuqs/adapters/testing"
import { describe, expect, it, vi } from "vitest"

import { SearchFilter } from "./data-table-filters"
import { useListParams } from "./use-list-params"

function Search() {
  const list = useListParams({ q: parseAsString })
  return (
    <SearchFilter
      label="Search items"
      value={list.filters.q}
      onChange={(value) => list.setFilter("q", value, { replace: true })}
    />
  )
}

describe("SearchFilter", () => {
  it("writes the text to the URL once typing pauses, replacing history", async () => {
    const onUrlUpdate = vi.fn<OnUrlUpdateFunction>()
    render(<Search />, {
      wrapper: withNuqsTestingAdapter({ searchParams: "?page=4", onUrlUpdate }),
    })

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search items" }),
      "rafi"
    )

    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalledOnce())
    const [event] = onUrlUpdate.mock.calls[0]!
    expect(event.queryString).toBe("?q=rafi")
    expect(event.options.history).toBe("replace")
  })

  it("shows the URL's value on load", () => {
    render(<Search />, {
      wrapper: withNuqsTestingAdapter({ searchParams: "?q=science" }),
    })
    expect(screen.getByRole("searchbox")).toHaveValue("science")
  })
})
