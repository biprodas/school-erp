import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import en from "../../../../../messages/en.json"
import type { StudentGuardian } from "~/api/generated/model"
import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { authKeys } from "~/features/auth/api"

import { GuardiansTab } from "./guardians-tab"

const ok = (data: unknown, meta?: unknown) =>
  new Response(
    JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }),
    { status: 200, headers: { "content-type": "application/json" } }
  )
const page = (items: unknown[]) =>
  ok(items, { page: 1, limit: 20, total: items.length, totalPages: 1 })

const LINKS = [
  {
    id: "l1",
    relation: "mother",
    isPrimary: true,
    isEmergency: false,
    guardian: { id: "g1", name: "Ayesha", phone: "01711000001", userId: "u1" },
  },
] as unknown as StudentGuardian[]

function mockApi() {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, "http://school.test")
    if (init?.method && init.method !== "GET") {
      return Promise.resolve(ok({ id: "new", guardian: { name: "Rahim" } }))
    }
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        ok({ isAdmin: true, permissions: [], plan: { modules: [] } })
      )
    }
    if (pathname === "/api/guardians" && searchParams.get("phone")) {
      return Promise.resolve(
        page([{ id: "g9", name: "Rahim", phone: "01711000009" }])
      )
    }
    return Promise.resolve(page([]))
  })
  vi.stubGlobal("fetch", fetchMock)
  const write = () =>
    fetchMock.mock.calls.find(
      ([, init]) => !!init?.method && init.method !== "GET"
    ) as unknown as [string, RequestInit] | undefined
  return { write }
}

function renderTab() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(authKeys.me, {
    isAdmin: true,
    permissions: [],
    plan: { modules: [] },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <GuardiansTab studentId="s1" links={LINKS} />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

beforeEach(() => resetUnsavedChanges())
afterEach(() => vi.unstubAllGlobals())

describe("GuardiansTab", () => {
  it("links the guardian already on file with a new guardian's phone", async () => {
    const { write } = mockApi()
    renderTab()

    await userEvent.click(
      await screen.findByRole("button", { name: "Link guardian" })
    )
    await userEvent.click(screen.getByRole("radio", { name: "New guardian" }))
    // Neither a phone nor an email: refused before any request.
    await userEvent.type(screen.getByLabelText("Name"), "Someone")
    await userEvent.click(screen.getByRole("button", { name: "Link" }))
    expect(await screen.findByText(en.validation.phoneOrEmail)).toBeTruthy()

    await userEvent.type(
      screen.getByLabelText("Phone (optional)"),
      "01711000009"
    )
    await userEvent.tab()
    expect(
      await screen.findByText(
        "Rahim is already a guardian at this school and will be linked."
      )
    ).toBeTruthy()
    await userEvent.selectOptions(screen.getByLabelText("Relation"), "father")
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Emergency contact" })
    )
    await userEvent.click(screen.getByRole("button", { name: "Link" }))

    await waitFor(() => expect(write()).toBeTruthy())
    const [url, init] = write()!
    expect(url).toBe("/api/students/s1/guardians")
    expect(JSON.parse(init.body as string)).toEqual({
      relation: "father",
      isPrimary: false,
      isEmergency: true,
      guardianId: "g9",
    })
  })

  it("creates a new guardian with an email", async () => {
    const { write } = mockApi()
    renderTab()

    await userEvent.click(
      await screen.findByRole("button", { name: "Link guardian" })
    )
    await userEvent.click(screen.getByRole("radio", { name: "New guardian" }))
    await userEvent.type(screen.getByLabelText("Name"), "Karim")
    await userEvent.type(
      screen.getByLabelText("Email (optional)"),
      "karim@example.com"
    )
    await userEvent.click(screen.getByRole("button", { name: "Link" }))

    await waitFor(() => expect(write()).toBeTruthy())
    expect(JSON.parse(write()![1].body as string)).toEqual({
      relation: "mother",
      isPrimary: false,
      isEmergency: false,
      createGuardian: { name: "Karim", email: "karim@example.com" },
    })
  })

  it("changes a link's flags", async () => {
    const { write } = mockApi()
    renderTab()

    await userEvent.click(
      await screen.findByRole("button", { name: "Edit Ayesha" })
    )
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Emergency contact" })
    )
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(write()).toBeTruthy())
    expect(write()![0]).toBe("/api/students/s1/guardians/l1")
    expect(write()![1].method).toBe("PATCH")
    expect(JSON.parse(write()![1].body as string)).toEqual({
      relation: "mother",
      isPrimary: true,
      isEmergency: true,
    })
  })

  it("unlinks a guardian after a confirmation", async () => {
    const { write } = mockApi()
    renderTab()

    await userEvent.click(
      await screen.findByRole("button", { name: "Unlink Ayesha" })
    )
    expect(await screen.findByText(/They are the main contact/)).toBeTruthy()
    await userEvent.click(screen.getByRole("button", { name: "Unlink" }))
    await waitFor(() => expect(write()).toBeTruthy())
    expect(write()![0]).toBe("/api/students/s1/guardians/l1")
    expect(write()![1].method).toBe("DELETE")
  })
})
