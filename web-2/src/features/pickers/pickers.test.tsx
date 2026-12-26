import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { NextIntlClientProvider } from "next-intl"
import { afterEach, describe, expect, it, vi } from "vitest"

import en from "../../../messages/en.json"

import { EmployeePicker } from "./pickers"

const employee = (id: string, fullName: string, employeeNumber: string) => ({
  id,
  fullName,
  employeeNumber,
  designation: { title: "Teacher" },
})

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

/** Answers `/api/employees?…` with matches and `/api/employees/:id` by id. */
function mockEmployees() {
  const rahman = employee("e1", "Rahman Ali", "EMP-0001")
  const karim = employee("e2", "Karim Uddin", "EMP-0002")
  const fetchMock = vi.fn((url: string) => {
    const { pathname, searchParams } = new URL(url, "http://school.test")
    if (pathname === "/api/employees/e2") {
      return Promise.resolve(json({ success: true, data: karim }))
    }
    const q = searchParams.get("q")?.toLowerCase()
    const items = [rahman, karim].filter(
      (e) => !q || e.fullName.toLowerCase().includes(q)
    )
    return Promise.resolve(
      json({
        success: true,
        data: q ? items : [rahman],
        meta: { page: 1, limit: 20, total: items.length, totalPages: 1 },
      })
    )
  })
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

function renderPicker(props: Partial<Parameters<typeof EmployeePicker>[0]>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <EmployeePicker value={null} onChange={() => {}} {...props} />
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("EmployeePicker", () => {
  it("searches the server as people type and reports the id", async () => {
    const fetchMock = mockEmployees()
    const onChange = vi.fn()
    renderPicker({ onChange })

    await userEvent.type(
      screen.getByRole("combobox", { name: "Staff member" }),
      "kar"
    )
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/employees?q=kar&limit=20",
        expect.anything()
      )
    )
    const option = await screen.findByRole("option", { name: /Karim Uddin/ })
    expect(option).toHaveTextContent("EMP-0002 · Teacher")

    await userEvent.click(option)
    expect(onChange).toHaveBeenCalledWith("e2")
  })

  it("loads a chosen record that isn't among the matches", async () => {
    const fetchMock = mockEmployees()
    renderPicker({ value: "e2" })

    await waitFor(() =>
      expect(screen.getByRole("combobox")).toHaveValue("Karim Uddin")
    )
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/employees/e2",
      expect.anything()
    )
  })
})
