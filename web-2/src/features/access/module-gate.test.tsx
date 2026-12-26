import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { describe, expect, it } from "vitest"

import en from "../../../messages/en.json"
import { authKeys } from "~/features/auth/api"

import { ModuleGate } from "./module-gate"

function renderGate(modules: string[]) {
  const client = new QueryClient()
  client.setQueryData(authKeys.me, { plan: { modules } })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <ModuleGate module="report_cards">
          <p>Report cards screen</p>
        </ModuleGate>
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

describe("ModuleGate", () => {
  it("shows the screen when the plan includes the module", () => {
    renderGate(["sis", "report_cards"])
    expect(screen.getByText("Report cards screen")).toBeInTheDocument()
  })

  it("explains when the plan doesn't", () => {
    renderGate(["sis"])
    expect(screen.queryByText("Report cards screen")).toBeNull()
    expect(screen.getByText("Not in your school's plan")).toBeInTheDocument()
  })
})
