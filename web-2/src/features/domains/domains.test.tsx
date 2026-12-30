import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { DomainsBoard } from "./components/domains-board"
import { domainSchema, domainState, hostnameOf, stopsAt } from "./domain"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/app/settings/domains",
}))
afterEach(() => vi.unstubAllGlobals())

const HOST = "erp.ideal.edu.bd"
const domain = (over: object = {}) => ({
  id: "d1",
  hostname: HOST,
  isPrimary: false,
  status: "pending",
  autoCheckUntil: "2027-01-02T06:00:00.000Z",
  verifiedAt: null,
  lastCheckedAt: null,
  dnsFailingSince: null,
  dnsRecords: [
    { type: "CNAME", name: HOST, value: "schools.lvh.me" },
    { type: "TXT", name: `_school-verify.${HOST}`, value: "token-123" },
  ],
  ...over,
})

const api = (
  list: object[],
  {
    write = () => ok({}) as Response,
    permissions = ["domains:read", "domains:manage"],
    modules = ["custom_domain"],
  } = {}
) =>
  mockApi(({ method, path }) => {
    if (path === "/api/auth/me") {
      return ok({ isAdmin: false, permissions, plan: { modules } })
    }
    if (path === "/api/domains" && method === "GET") return ok(list)
    if (path.startsWith("/api/domains")) return write()
    return undefined
  })
const show = (permissions = ["domains:read", "domains:manage"]) =>
  renderApp(<DomainsBoard />, "", permissions)

describe("a domain", () => {
  it("is read from whatever was pasted", () => {
    expect(hostnameOf(" https://ERP.Ideal.edu.bd/login?x=1 ")).toBe(HOST)
    expect(hostnameOf("erp.ideal.edu.bd.:443")).toBe("erp.ideal.edu.bd")
    expect(
      domainSchema.safeParse({ hostname: `http://${HOST}/` }).data
    ).toEqual({ hostname: HOST })
    for (const hostname of ["", "erp", "not a host", "-a.edu.bd", "a..bd"]) {
      expect(domainSchema.safeParse({ hostname }).success).toBe(false)
    }
  })

  it("fails for a week before it stops", () => {
    const since = "2026-12-01T00:00:00.000Z"
    expect(domainState({ status: "active", dnsFailingSince: since })).toBe(
      "failing"
    )
    expect(stopsAt(since)).toBe("2026-12-08T00:00:00.000Z")
  })
})

describe("the domains page", () => {
  it("adds a domain, and explains a refusal", async () => {
    let answer = fail(400, "DOMAIN_IS_APEX")
    const calls = api([], { write: () => answer })
    show()
    const user = userEvent.setup()
    const field = await screen.findByLabelText("Domain")
    await user.type(field, "https://ideal.com/")
    await user.click(screen.getByRole("button", { name: "Add domain" }))
    expect(await screen.findByText(/Add a name in front/)).toBeTruthy()

    answer = ok(domain())
    await user.clear(field)
    await user.type(field, HOST)
    await user.click(screen.getByRole("button", { name: "Add domain" }))
    await waitFor(() => expect(calls.writes()).toHaveLength(2))
    expect(calls.writes()[1].body).toEqual({ hostname: HOST })
    await waitFor(() => expect(field).toHaveProperty("value", ""))
  })

  it("shows the records to create and which one was found", async () => {
    api([domain()], {
      write: () => ok({ ...domain(), check: { cname: true, txt: false } }),
    })
    show()
    const user = userEvent.setup()
    expect(await screen.findByText("token-123")).toBeTruthy()
    expect(
      screen.queryByRole("button", { name: "Make main address" })
    ).toBeNull()
    await user.click(screen.getByRole("button", { name: "Check now" }))
    expect(await screen.findByText(/Not everything is there yet/)).toBeTruthy()
    expect(screen.getAllByText("Found")).toHaveLength(1)
    expect(screen.getAllByText("Not found")).toHaveLength(1)
  })

  it("asks before making a working domain the main address", async () => {
    const calls = api([domain({ status: "verified" })])
    show()
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("button", { name: "Make main address" })
    )
    const dialog = await screen.findByRole("alertdialog")
    expect(dialog.textContent).toContain("/login")
    expect(calls.writes()).toHaveLength(0)
    await user.click(
      within(dialog).getByRole("button", { name: "Make main address" })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0]).toMatchObject({
      method: "POST",
      path: "/api/domains/d1/primary",
    })
  })

  it("can still be undone and removed after the plan changed", async () => {
    const calls = api([domain({ status: "active", isPrimary: true })], {
      modules: [],
    })
    show()
    const user = userEvent.setup()
    expect(await screen.findByText(/doesn't include custom/)).toBeTruthy()
    expect(screen.queryByLabelText("Domain")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Stop using as main" }))
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Stop using as main",
      })
    )
    await waitFor(() => expect(calls.writes()).toHaveLength(1))
    expect(calls.writes()[0]).toMatchObject({
      method: "DELETE",
      path: "/api/domains/d1/primary",
    })
    expect(screen.getByRole("button", { name: `Remove ${HOST}` })).toBeTruthy()
  })

  it("only shows them without the right to manage", async () => {
    api([domain()], { permissions: ["domains:read"] })
    show(["domains:read"])
    expect(await screen.findByText("token-123")).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull()
  })
})
