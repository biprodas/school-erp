import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { resetUnsavedChanges } from "~/components/forms/unsaved-changes"
import { fail, mockApi, ok, renderApp } from "~/test/api"

import { MessageTemplates } from "./message-templates"

afterEach(() => {
  resetUnsavedChanges()
  vi.unstubAllGlobals()
})

const PATH = "/api/notification-templates"

const template = (over: object = {}) => ({
  id: null as string | null,
  key: "noticePublished",
  channel: "inApp",
  locale: "en",
  subject: "Notice: {title}",
  body: "{summary}",
  defaultSubject: "Notice: {title}",
  defaultBody: "{summary}",
  variables: ["title", "summary"],
  enabled: true,
  upcoming: false,
  ...over,
})

/** A backend that keeps what is saved and goes back when reset. */
function backend(save?: Response) {
  let own: { subject: string; body: string } | null = null
  return mockApi(({ method, path, body }) => {
    if (path === PATH && method === "PUT") {
      if (save) return save
      own = body as typeof own
      return ok(template({ id: "t1", ...own }))
    }
    if (path === `${PATH}/t1` && method === "DELETE") {
      own = null
      return ok(null)
    }
    if (path !== PATH) return undefined
    return ok([
      template(own ? { id: "t1", subject: own.subject, body: own.body } : {}),
      template({ channel: "email", enabled: false }),
      template({ locale: "bn", subject: "নোটিশ: {title}" }),
      template({
        key: "absent",
        subject: "{student_name} was absent",
        upcoming: true,
        variables: ["student_name"],
      }),
    ])
  })
}

const edit = () =>
  screen.findByRole("button", { name: "Edit Notice, In the app" })

it("shows each text and whether it is sent", async () => {
  backend()
  renderApp(<MessageTemplates />)
  await edit()
  expect(screen.getByText("Turned off")).toBeTruthy()
  expect(screen.getByText("Not sent yet")).toBeTruthy()
  expect(screen.getByText(/go out in English/)).toBeTruthy()
  expect(screen.queryByText("নোটিশ: {title}")).toBeNull()

  await userEvent.selectOptions(screen.getByLabelText("Language"), "বাংলা")
  expect(await screen.findByText("নোটিশ: {title}")).toBeTruthy()
  expect(screen.getByText(/used only if you change/)).toBeTruthy()
})

it("rewrites a text with a placeholder at the cursor, then resets it", async () => {
  const api = backend()
  renderApp(<MessageTemplates />)
  await userEvent.click(await edit())
  const form = within(
    await screen.findByRole("dialog", { name: "Edit Notice" })
  )
  const title = form.getByLabelText("Title") as HTMLInputElement
  await userEvent.clear(title)
  await userEvent.type(title, "New:  today")
  title.setSelectionRange(5, 5)
  await userEvent.click(form.getByRole("button", { name: /^Notice title/ }))
  expect(title.value).toBe("New: {title} today")
  expect(form.getByText("New: Sports day today")).toBeTruthy()
  await userEvent.click(form.getByRole("button", { name: "Save" }))

  expect(await screen.findByText("Your wording")).toBeTruthy()
  expect(api.writes()[0]!.body).toEqual({
    key: "noticePublished",
    channel: "inApp",
    locale: "en",
    subject: "New: {title} today",
    body: "{summary}",
  })

  await userEvent.click(
    screen.getByRole("button", {
      name: "Use default for Notice, In the app",
    })
  )
  const confirm = within(await screen.findByRole("alertdialog"))
  expect(confirm.getByText("Notice: {title}")).toBeTruthy()
  await userEvent.click(confirm.getByRole("button", { name: "Use default" }))
  await waitFor(() => expect(screen.queryByText("Your wording")).toBeNull())
  expect(api.writes()[1]).toMatchObject({
    method: "DELETE",
    path: `${PATH}/t1`,
  })
})

it("refuses a misspelt placeholder before sending", async () => {
  const api = backend()
  renderApp(<MessageTemplates />)
  await userEvent.click(await edit())
  const form = within(await screen.findByRole("dialog"))
  // `{{` types one brace.
  await userEvent.type(form.getByLabelText("Text"), " {{titel}")
  await userEvent.click(form.getByRole("button", { name: "Save" }))
  expect(await form.findByText(/Use only the placeholders/)).toBeTruthy()
  expect(api.writes()).toEqual([])
})

it("says when the server refuses", async () => {
  backend(fail(400, "UNKNOWN_PLACEHOLDER"))
  renderApp(<MessageTemplates />)
  await userEvent.click(await edit())
  const form = within(await screen.findByRole("dialog"))
  await userEvent.type(form.getByLabelText("Text"), "!")
  await userEvent.click(form.getByRole("button", { name: "Save" }))
  expect(await form.findByText(/Use only the placeholders/)).toBeTruthy()
})
