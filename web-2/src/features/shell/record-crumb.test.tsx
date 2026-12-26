import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it, vi } from "vitest"

import en from "../../../messages/en.json"

import { NavBreadcrumb } from "./components/nav-breadcrumb"
import { useRecordCrumb } from "./record-crumb"

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/staff/departments/d1",
  useRouter: () => ({ push: vi.fn() }),
}))

function DetailPage() {
  useRecordCrumb("Science")
  return null
}

describe("record crumb", () => {
  it("ends the breadcrumb with the record, after a link to its list", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <NavBreadcrumb />
        <DetailPage />
      </NextIntlClientProvider>
    )
    expect(await screen.findByText("Science")).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByRole("link", { name: "Departments" })).toHaveAttribute(
      "href",
      "/dashboard/staff/departments"
    )
  })
})
