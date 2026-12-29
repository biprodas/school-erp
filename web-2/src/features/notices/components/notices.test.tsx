import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, page, renderApp } from "~/test/api"

import { Notices } from "./notices"

beforeEach(() => resetUnsavedChanges())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const FEED = {
  id: "n1",
  title: "Picnic on Thursday",
  body: "Bring lunch.",
  pinned: true,
  publishAt: "2026-12-20T04:00:00.000Z",
  authorName: "Head Teacher",
  attachments: [
    { fileId: "f1", name: "route.pdf", mime: "application/pdf", size: 10 },
  ],
  read: false,
}
const SENT = {
  ...FEED,
  status: "live",
  audience: { type: "section", ids: ["s1", "s2", "s3", "s4"] },
  audienceTargets: ["A", "B", "C", "D"].map((name, i) => ({
    id: `s${i + 1}`,
    name: `Class 6 ${name}`,
  })),
  attachmentFileIds: ["f1"],
  expiresAt: "2099-12-31T18:00:00.000Z",
  isPublic: false,
  canEdit: true,
  notifiedAt: "2026-12-20T04:00:00.000Z",
}
const READS = {
  noticeId: "n1",
  audience: 2,
  read: 1,
  readers: [{ userId: "u1", name: "Karim", readAt: "2026-12-21T04:00:00Z" }],
  unread: [{ userId: "u2", name: "Salma" }],
}
const OPTIONS = {
  schoolWide: true,
  roles: [{ id: "r1", name: "accountant" }],
  classes: [{ id: "c6", name: "Class 6" }],
  sections: [{ id: "s1", name: "A", className: "Class 6" }],
  groups: [],
}

const me = (...permissions: string[]) =>
  ok({ isAdmin: false, permissions, plan: { modules: [] } })

describe("the feed", () => {
  it("opens a notice, marks it read and opens its file", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null)
    let read = false
    const api = mockApi(({ method, path }) => {
      if (method === "POST") {
        read = true
        return ok(null)
      }
      if (path === "/api/auth/me") return me()
      if (path === "/api/notices/feed") return page([{ ...FEED, read }])
      if (path === "/api/notices/n1") return ok({ ...FEED, read })
      if (path === "/api/notices/n1/attachments/f1") {
        return ok({ url: "https://files.test/route.pdf" })
      }
      return undefined
    })
    renderApp(<Notices />, "", [])

    // Without a notices key there is nothing to send or check.
    await userEvent.click(
      await screen.findByRole("button", { name: /^Picnic on Thursday.*unread/ })
    )
    expect(screen.queryByRole("tab")).toBeNull()
    const sheet = await screen.findByRole("dialog", {
      name: "Picnic on Thursday",
    })
    await waitFor(() =>
      expect(api.writes().map((c) => c.path)).toEqual(["/api/notices/n1/read"])
    )
    await userEvent.click(
      within(sheet).getByRole("button", { name: "route.pdf" })
    )
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        "https://files.test/route.pdf",
        "_blank",
        "noopener"
      )
    )
    await userEvent.keyboard("{Escape}")
    expect(
      await screen.findByRole("button", { name: "Picnic on Thursday" })
    ).toBeTruthy()
  })

  it("explains a link to a notice that is gone", async () => {
    mockApi(({ path }) =>
      path === "/api/notices/old" ? fail(404, "NOT_FOUND") : undefined
    )
    renderApp(<Notices />, "?notice=old")
    expect((await screen.findByRole("alert")).textContent).toContain(
      "It may have expired or been removed"
    )
  })
})

describe("sent notices", () => {
  it("shows whom one reaches and who has read it, and deletes it", async () => {
    const api = mockApi(({ method, path }) => {
      if (method === "DELETE") return ok(null)
      if (path === "/api/notices") return page([SENT])
      if (path === "/api/notices/n1/details") return ok(SENT)
      if (path === "/api/notices/n1/reads") return ok(READS)
      return undefined
    })
    renderApp(<Notices />, "?view=sent&notice=n1")

    const sheet = await screen.findByRole("dialog", {
      name: "Picnic on Thursday",
    })
    expect(
      await within(sheet).findByText("1 of 2 people have read it")
    ).toBeTruthy()
    expect(
      within(sheet).getByText("For Class 6 A, Class 6 B, Class 6 C and 1 more")
    ).toBeTruthy()
    // The last day it shows, not the midnight after it.
    expect(within(sheet).getByText("31 Dec 2099")).toBeTruthy()
    expect(within(sheet).getByText("Karim")).toBeTruthy()
    await userEvent.click(
      within(sheet).getByRole("tab", { name: "Not yet (1)" })
    )
    expect(await within(sheet).findByText("Salma")).toBeTruthy()

    await userEvent.click(within(sheet).getByRole("button", { name: "Delete" }))
    const ask = await screen.findByRole("alertdialog")
    await userEvent.click(within(ask).getByRole("button", { name: "Delete" }))
    await waitFor(() =>
      expect(api.writes()).toMatchObject([
        { method: "DELETE", path: "/api/notices/n1" },
      ])
    )
  })

  it("changes a published one without asking when to publish", async () => {
    const api = mockApi(({ method, path }) => {
      if (method === "PATCH" || path === "/api/notices/n1/details") {
        return ok(SENT)
      }
      if (path === "/api/notices/n1/reads") return ok(READS)
      if (path === "/api/notices/audiences") return ok(OPTIONS)
      return undefined
    })
    renderApp(<Notices />, "?view=sent&notice=n1")
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }))
    const form = await screen.findByRole("dialog", { name: "Change notice" })
    // Sections it names that aren't offered any more stay ticked.
    expect(
      (await within(form).findAllByRole("checkbox", { checked: true })).length
    ).toBe(5)
    expect(within(form).queryByRole("radio")).toBeNull()
    const title = within(form).getByLabelText("Title")
    await userEvent.clear(title)
    await userEvent.type(title, "Picnic moved")
    await userEvent.click(within(form).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(api.writes().filter((c) => c.method === "PATCH")).toHaveLength(1)
    )
    const [{ body }] = api.writes().filter((c) => c.method === "PATCH")
    expect(body).toMatchObject({
      title: "Picnic moved",
      audience: { type: "section", ids: ["s1", "s2", "s3", "s4"] },
      attachmentFileIds: ["f1"],
    })
    expect(body).not.toHaveProperty("publishAt")
    expect(body).not.toHaveProperty("expiresAt")
  })
})

describe("writing a notice", () => {
  const compose = async () => {
    await userEvent.click(
      await screen.findByRole("button", { name: "New notice" })
    )
    const form = await screen.findByRole("dialog", { name: "New notice" })
    await userEvent.type(within(form).getByLabelText("Title"), "Holiday")
    await userEvent.type(
      within(form).getByLabelText("Message"),
      "Closed on Sunday."
    )
    return form
  }

  it("schedules one for a class, in the school's time, with a file", async () => {
    const api = mockApi(({ method, path }) => {
      if (path === "/api/notices/audiences") return ok(OPTIONS)
      if (path === "/api/notices/reach") return ok({ people: 42 })
      if (path === "/api/notices/attachments") return ok({ fileId: "f9" })
      if (method === "POST") return ok({ ...SENT, status: "scheduled" })
      return undefined
    })
    renderApp(<Notices />)
    const form = await compose()
    await userEvent.selectOptions(
      await within(form).findByLabelText("For"),
      "Classes"
    )
    await userEvent.click(within(form).getByRole("button", { name: "Publish" }))
    expect(await within(form).findByText("Choose at least one")).toBeTruthy()

    await userEvent.click(
      within(form).getByRole("checkbox", { name: "Class 6" })
    )
    expect(await within(form).findByText("Reaches 42 people")).toBeTruthy()
    await userEvent.upload(
      within(form).getByLabelText(/Add a file/),
      new File(["%PDF-1.4"], "list.pdf", { type: "application/pdf" })
    )
    expect(
      await within(form).findByRole("button", { name: "Remove list.pdf" })
    ).toBeTruthy()
    await userEvent.click(
      within(form).getByRole("radio", { name: "Schedule for later" })
    )
    await userEvent.type(
      within(form).getByLabelText("Date and time"),
      "2098-05-01T08:00"
    )
    await userEvent.type(
      within(form).getByLabelText("Last day to show it (optional)"),
      "2098-05-03"
    )
    await userEvent.click(
      within(form).getByRole("button", { name: "Schedule" })
    )
    await waitFor(() => {
      const sent = api.writes().find((c) => c.path === "/api/notices")
      expect(sent?.body).toEqual({
        title: "Holiday",
        body: "Closed on Sunday.",
        audience: { type: "class", ids: ["c6"] },
        publishAt: "2098-05-01T02:00:00.000Z",
        expiresAt: "2098-05-03T18:00:00.000Z",
        pinned: false,
        isPublic: false,
        attachmentFileIds: ["f9"],
      })
    })
  })

  it("addresses people found by name", async () => {
    const api = mockApi(({ path, query }) => {
      if (path === "/api/notices/audiences") return ok(OPTIONS)
      if (path === "/api/notices/reach") return ok({ people: 1 })
      if (path === "/api/notices/people") {
        return ok(
          query.get("q") === "karim"
            ? [
                {
                  userId: "u1",
                  name: "Karim Ahmed",
                  roles: ["accountant"],
                  phoneEnding: "4567",
                },
              ]
            : []
        )
      }
      if (path === "/api/notices") return ok(SENT)
      return undefined
    })
    renderApp(<Notices />)
    const form = await compose()
    await userEvent.selectOptions(
      await within(form).findByLabelText("For"),
      "Individual people"
    )
    // Enter searches; it must not send the notice.
    await userEvent.type(
      within(form).getByLabelText("Which people?"),
      "karim{Enter}"
    )
    await userEvent.click(
      await within(form).findByRole("checkbox", { name: /Karim Ahmed/ })
    )
    expect(
      within(form).getByRole("button", { name: "Remove Karim Ahmed" })
    ).toBeTruthy()
    await userEvent.click(within(form).getByRole("button", { name: "Publish" }))
    await waitFor(() =>
      expect(
        api
          .writes()
          .filter((c) => c.path === "/api/notices")
          .map((c) => c.body)
      ).toMatchObject([{ audience: { type: "users", ids: ["u1"] } }])
    )
  })

  it("offers a teacher only their sections", async () => {
    mockApi(({ path }) => {
      if (path === "/api/auth/me") return me("notices:read", "notices:manage")
      return path === "/api/notices/audiences"
        ? ok({ ...OPTIONS, schoolWide: false, roles: [], classes: [] })
        : undefined
    })
    renderApp(<Notices />, "", ["notices:read", "notices:manage"])
    const form = await compose()
    const audience = await within(form).findByLabelText("For")
    expect(
      within(audience)
        .getAllByRole("option")
        .map((o) => o.textContent)
    ).toEqual(["Choose who it's for", "Sections"])
    expect(within(form).queryByText(/public home page/)).toBeNull()
  })
})
