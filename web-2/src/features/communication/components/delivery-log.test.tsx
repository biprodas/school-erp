import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { mockApi, ok, page, renderApp } from "~/test/api"

import { DeliveryLog } from "./delivery-log"

afterEach(() => {
  vi.unstubAllGlobals()
})

const entry = (over: object = {}) => ({
  id: "l1",
  channel: "email",
  status: "sent",
  templateKey: "noticePublished",
  recipientName: "Karim Ahmed",
  address: "karim@example.test",
  subject: "Notice: Picnic",
  body: "Thursday at 9.\nBring lunch.",
  error: null,
  attempts: 1,
  createdAt: "2026-12-01T04:00:00.000Z",
  sentAt: "2026-12-01T04:00:05.000Z",
  ...over,
})

const LOG = "/api/communication-log"

/** The table; the phone's cards repeat it. */
const table = () => screen.findByRole("table")

it("lists messages with who got them and how they fared", async () => {
  mockApi(({ path }) =>
    path === LOG
      ? page([
          entry(),
          entry({ id: "l2", channel: "in_app", address: null }),
          entry({ id: "l3", recipientName: null, status: "failed" }),
        ])
      : undefined
  )
  renderApp(<DeliveryLog />)
  const t = within(await table())
  await t.findAllByText("Karim Ahmed")
  expect(t.getByText("In the app")).toBeTruthy()
  expect(t.getByText("Removed account")).toBeTruthy()
  expect(t.getByText("Failed")).toBeTruthy()
})

it("opens a failed email with its text and the reason", async () => {
  mockApi(({ path }) =>
    path === LOG
      ? page([
          entry({
            status: "failed",
            error: "550 No such user",
            attempts: 3,
            sentAt: null,
          }),
        ])
      : undefined
  )
  renderApp(<DeliveryLog />)
  await userEvent.click(
    await within(await table()).findByRole("button", { name: "Notice: Picnic" })
  )
  const sheet = within(
    await screen.findByRole("dialog", { name: "Notice: Picnic" })
  )
  expect(sheet.getByText("This email couldn't be sent")).toBeTruthy()
  expect(sheet.getByText("550 No such user")).toBeTruthy()
  expect(sheet.getByText("Not yet")).toBeTruthy()
  expect(sheet.getByText(/Bring lunch/)).toBeTruthy()
})

it("asks the server for the URL's filters, and changes them", async () => {
  const api = mockApi(({ path }) =>
    path === LOG ? page([entry()]) : undefined
  )
  renderApp(
    <DeliveryLog />,
    "status=failed&about=feeDue&from=2026-12-01&page=2"
  )
  await table()
  const last = () =>
    Object.fromEntries(api.calls.filter((c) => c.path === LOG).at(-1)!.query)
  expect(last()).toEqual({
    page: "2",
    limit: "20",
    status: "failed",
    templateKey: "feeDue",
    from: "2026-12-01",
  })
  await userEvent.selectOptions(screen.getByLabelText("Channel"), "Email")
  await waitFor(() =>
    expect(last()).toMatchObject({ page: "1", channel: "email" })
  )
  await userEvent.type(
    screen.getByRole("searchbox", { name: "Name, email or message" }),
    "karim"
  )
  await waitFor(() => expect(last()).toMatchObject({ q: "karim" }))
})

it("is closed without communication:read", async () => {
  const api = mockApi(({ path }) =>
    path === "/api/auth/me"
      ? ok({ isAdmin: false, permissions: [], plan: { modules: [] } })
      : undefined
  )
  renderApp(<DeliveryLog />, "", [])
  await waitFor(() =>
    expect(api.calls.some((c) => c.path === "/api/auth/me")).toBe(true)
  )
  expect(screen.queryByRole("table")).toBeNull()
  expect(api.calls.some((c) => c.path === LOG)).toBe(false)
})
