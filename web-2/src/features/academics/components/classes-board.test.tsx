import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { withNuqsTestingAdapter } from "nuqs/adapters/testing"
import { afterEach, describe, expect, it, vi } from "vitest"

import en from "../../../../messages/en.json"
import { authKeys } from "~/features/auth/api"

import { ClassesBoard } from "./classes-board"

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
const page = (data: unknown[], page = 1, totalPages = 1) =>
  json({
    success: true,
    data,
    meta: { page, limit: 100, total: data.length, totalPages },
  })

const CLASSES = [
  { id: "c6", name: "Class 6", level: 6, isActive: true },
  { id: "c7", name: "Class 7", level: 7, isActive: true },
]
const section = (id: string, classId: string, name: string) => ({
  id,
  classId,
  academicYearId: "y1",
  name,
  shift: null,
  isActive: true,
})

/**
 * The API the board reads: the current session, classes, and sections
 * in two pages (the board must read them all).
 */
function mockApi({
  noCurrent = false,
  create,
}: { noCurrent?: boolean; create?: () => Response } = {}) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, "http://school.test")
    if (pathname === "/api/academic-years/current") {
      return Promise.resolve(
        noCurrent
          ? json(
              {
                success: false,
                statusCode: 404,
                code: "NO_CURRENT_SESSION",
                message: "x",
              },
              404
            )
          : json({ success: true, data: { id: "y1", name: "2027" } })
      )
    }
    if (pathname === "/api/classes") return Promise.resolve(page(CLASSES))
    if (pathname === "/api/auth/me") {
      return Promise.resolve(
        json({
          success: true,
          data: { isAdmin: true, permissions: [], plan: { modules: [] } },
        })
      )
    }
    if (pathname === "/api/settings/display") {
      return Promise.resolve(
        json({
          success: true,
          data: {
            locale: { timeZone: "Asia/Dhaka", dateFormat: "DD/MM/YYYY" },
          },
        })
      )
    }
    if (pathname === "/api/academic-years") {
      return Promise.resolve(
        page([{ id: "y1", name: "2027", isCurrent: true }])
      )
    }
    if (pathname === "/api/sections" && init?.method === "POST") {
      return Promise.resolve(
        create?.() ??
          json({ success: true, data: section("s3", "c6", "C") }, 201)
      )
    }
    if (pathname === "/api/sections") {
      return Promise.resolve(
        searchParams.get("page") === "2"
          ? page([section("s2", "c6", "B")], 2, 2)
          : page([section("s1", "c6", "A")], 1, 2)
      )
    }
    return Promise.resolve(json({ success: true, data: [] }))
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

function renderBoard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(authKeys.me, {
    isAdmin: true,
    permissions: [],
    plan: { modules: [] },
  })
  const Nuqs = withNuqsTestingAdapter()
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <Nuqs>
          <ClassesBoard />
        </Nuqs>
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

afterEach(() => vi.unstubAllGlobals())

describe("ClassesBoard", () => {
  it("shows each class with its sections from every page", async () => {
    mockApi()
    renderBoard()

    const class6 = await screen.findByRole("list", {
      name: "Sections of Class 6",
    })
    expect(within(class6).getAllByRole("listitem")).toHaveLength(2)
    expect(
      screen.getByRole("button", { name: "Section Class 6 – B" })
    ).toBeInTheDocument()
    expect(
      screen.getByText("No sections in this session yet.")
    ).toBeInTheDocument()
  })

  it("adds a section inline, suggesting the next letter", async () => {
    const fetchMock = mockApi()
    renderBoard()
    await screen.findByRole("list", { name: "Sections of Class 6" })

    const [addToClass6] = screen.getAllByRole("button", { name: "Add section" })
    await userEvent.click(addToClass6!)
    const field = screen.getByLabelText("Name of the new section of Class 6")
    expect(field).toHaveValue("C")
    await userEvent.type(field, "{Enter}")

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/sections",
        expect.objectContaining({ method: "POST" })
      )
    )
    const post = fetchMock.mock.calls.find(
      ([, init]) => init?.method === "POST"
    )!
    expect(JSON.parse(post[1]!.body as string)).toEqual({
      academicYearId: "y1",
      classId: "c6",
      name: "C",
    })
  })

  it("explains a name the class already has", async () => {
    mockApi({
      create: () =>
        json(
          {
            success: false,
            statusCode: 409,
            code: "SECTION_NAME_TAKEN",
            message: "x",
          },
          409
        ),
    })
    renderBoard()
    await screen.findByRole("list", { name: "Sections of Class 6" })

    const [addToClass6] = screen.getAllByRole("button", { name: "Add section" })
    await userEvent.click(addToClass6!)
    await userEvent.type(
      screen.getByLabelText("Name of the new section of Class 6"),
      "{Enter}"
    )
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This class already has a section with this name."
    )
  })

  it("points to sessions when there is no current one", async () => {
    mockApi({ noCurrent: true })
    renderBoard()
    expect(await screen.findByText("No current session")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Go to sessions" })
    ).toHaveAttribute("href", "/dashboard/academics/sessions")
  })
})
