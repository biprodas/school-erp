import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mockApi, ok, renderApp } from "~/test/api"

import { NavCount } from "./nav-count"

afterEach(() => vi.unstubAllGlobals())

describe("NavCount", () => {
  it("shows how many approvals wait, and nothing at zero", async () => {
    mockApi(({ path }) =>
      path === "/api/fee-approvals/pending"
        ? ok({ adjustments: 2, discounts: 1 })
        : undefined
    )
    const { container } = renderApp(<NavCount id="feeApprovals" />)
    expect(
      (await screen.findByText("requests waiting")).parentElement?.textContent
    ).toBe("3requests waiting")
    vi.unstubAllGlobals()
    mockApi(({ path }) =>
      path === "/api/fee-approvals/pending"
        ? ok({ adjustments: 0, discounts: 0 })
        : undefined
    )
    const empty = renderApp(<NavCount id="feeApprovals" />)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(empty.container.textContent).toBe("")
    expect(container.textContent).toContain("3")
  })
})
