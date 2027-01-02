import type { Browser, Page } from "@playwright/test"

import { adminUrl, E2E, onHost, uniqueId } from "./support/env"
import { linkFromMail } from "./support/mail"
import { bff, createSchool, settle } from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F9: the platform console's screens, as a super admin and as support.

const SUPPORT_PASSWORD = "Support-pass-123"

async function signInTo(page: Page, email: string, password: string) {
  await page.goto(adminUrl("/login"))
  await settle(page)
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await page.waitForURL((url) => !url.pathname.startsWith("/login"))
  await settle(page)
}

const signInAsSuperAdmin = (page: Page) =>
  signInTo(page, E2E.admin.email, E2E.admin.password)

/** A second browser, signed in as someone else. */
async function otherPage(browser: Browser, viewport: Page) {
  const context = await browser.newContext({
    viewport: viewport.viewportSize(),
  })
  return context.newPage()
}

const noSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(0)

test("a super admin runs a school's trial, plan and limits; support sees it read-only", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  const school = await createSchool("console")
  await signInAsSuperAdmin(page)
  await expectAccessible(page)

  // Support joins the team with a temporary password.
  await page.getByRole("link", { name: "Platform users" }).first().click()
  await expect(page).toHaveURL(adminUrl("/users"))
  await settle(page)
  await expectAccessible(page)
  const email = `${uniqueId("support")}@example.test`
  await page.getByRole("button", { name: "Add a person" }).click()
  const add = page.getByRole("dialog", { name: "Add a person" })
  await add.getByLabel("Name").fill("Sadia Support")
  await add.getByLabel("Email").fill(email)
  await expectAccessible(page)
  await add.getByRole("button", { name: "Add a person" }).click()
  const added = page.getByRole("dialog", { name: "Person added" })
  const temporary = await added.locator("dd").nth(1).innerText()
  await added.getByRole("button", { name: "Done" }).click()

  // The school: trial, plan and limits.
  await page.goto(adminUrl(`/schools?q=${school.slug}`))
  await settle(page)
  await noSidewaysScroll(page)
  await expectAccessible(page)
  await page.getByRole("link", { name: school.name }).first().click()
  await expect(
    page.getByRole("heading", { level: 1, name: school.name })
  ).toBeVisible()
  const schoolUrl = page.url()
  await settle(page)
  await noSidewaysScroll(page)
  await expectAccessible(page)

  await page.getByRole("button", { name: "Extend trial" }).click()
  const trial = page.getByRole("dialog", { name: "Extend trial" })
  await trial.getByLabel(/Days to add/).fill("30")
  const newEnd = /on (.+)\./.exec(
    await trial.getByText(/The trial will end on/).innerText()
  )![1]
  await trial.getByRole("button", { name: "Extend" }).click()
  await expect(page.getByText(`Trial until ${newEnd}`)).toBeVisible()

  await page.getByRole("button", { name: "Change plan" }).click()
  const plan = page.getByRole("dialog", { name: "Change plan" })
  await plan.getByLabel("Plan", { exact: true }).selectOption("basic")
  await plan.getByRole("checkbox", { name: "Transport" }).click()
  await expectAccessible(page)
  await plan.getByRole("button", { name: "Save" }).click()
  await expect(plan).toBeHidden()
  await expect(page.getByText("Transport (add-on)")).toBeVisible()
  await expect(page.getByText("Basic", { exact: true })).toBeVisible()

  await page.getByRole("button", { name: "Change limits" }).click()
  const limits = page.getByRole("dialog", { name: "Change limits" })
  await limits.getByLabel("Limit: Active students").selectOption("own")
  await limits.getByLabel("At most").fill("250")
  await expectAccessible(page)
  await limits.getByRole("button", { name: "Save limits" }).click()
  await expect(page.getByText("0 of 250")).toBeVisible()

  // Everything is in the log, a click from the school.
  await page.getByRole("link", { name: "What was done here" }).click()
  await settle(page)
  await expectAccessible(page)
  await page
    .getByRole("button", { name: "Limits changed" })
    .filter({ visible: true })
    .click()
  const entry = page.getByRole("dialog", { name: "Limits changed" })
  await expect(entry.getByText("250")).toBeVisible()
  await entry.getByRole("button", { name: "Close" }).click()
  await expect(
    page.getByRole("button", { name: `About ${school.name}` })
  ).toBeVisible()

  // Support signs in, has to choose a password, and can only look.
  const support = await otherPage(browser, page)
  await signInTo(support, email, temporary)
  await expect(support).toHaveURL(adminUrl("/change-password"))
  await support.goto(adminUrl("/schools"))
  await expect(support).toHaveURL(adminUrl("/change-password"))
  await settle(support)
  await support.locator("#currentPassword").fill(temporary)
  await support.locator("#password").fill(SUPPORT_PASSWORD)
  await support.locator("#confirmPassword").fill(SUPPORT_PASSWORD)
  await support.getByRole("button", { name: "Change password" }).click()
  await support.waitForURL(adminUrl("/"))
  await expect(
    support.getByRole("link", { name: "Platform users" })
  ).toHaveCount(0)
  await expect(
    support.getByRole("button", { name: "Open the job dashboard" })
  ).toHaveCount(0)

  await support.goto(schoolUrl)
  await expect(support.getByText("0 of 250")).toBeVisible()
  await expect(support.getByText(`Trial until ${newEnd}`)).toBeVisible()
  for (const name of [
    "Extend trial",
    "Change plan",
    "Change limits",
    "Transfer ownership",
  ]) {
    await expect(support.getByRole("button", { name })).toHaveCount(0)
  }
  await support.goto(adminUrl("/users"))
  await expect(support.getByText("You can't see this")).toBeVisible()
  await support.goto(adminUrl("/plans"))
  await expect(support.getByText(/Only super admins/)).toBeVisible()
  await expect(support.getByRole("button", { name: /^Edit/ })).toHaveCount(0)
  // The server refuses too, whatever the page shows.
  const schoolId = schoolUrl.split("/").at(-1)
  await expect(
    bff(support, `/organizations/${schoolId}/trial/extend`, {
      method: "POST",
      body: { days: 5 },
    })
  ).rejects.toThrow(/403/)
  await support.context().close()

  // Off the team again: the account stays, without the console.
  await page.goto(adminUrl(`/users?q=${encodeURIComponent(email)}`))
  await settle(page)
  await page
    .getByRole("button", { name: "Actions for Sadia Support" })
    .filter({ visible: true })
    .click()
  await page.getByRole("menuitem", { name: "Remove from the team" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove from the team" })
    .click()
  await expect(
    page.getByText("Sadia Support is no longer on the team")
  ).toBeVisible()
})

test("a super admin creates a school for a customer, edits it, and suspends it", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000)
  const slug = uniqueId("made").toLowerCase()
  const email = `owner-${slug}@example.test`
  await signInAsSuperAdmin(page)
  await page.goto(adminUrl(`/schools?q=${slug}`))
  await settle(page)
  await page.getByRole("button", { name: "New school" }).click()
  const create = page.getByRole("dialog", { name: "New school" })
  await create.getByLabel("School name").fill(`E2E ${slug}`)
  await create.getByLabel("Web address").fill(slug)
  await expect(create.getByText(/is free$/)).toBeVisible()
  await create.getByLabel("Name", { exact: true }).fill("Rina Akter")
  await create.getByLabel("Email").fill(email)
  await expectAccessible(page)
  await create.getByRole("button", { name: "Create school" }).click()

  await page.waitForURL(/\/schools\/[0-9a-f-]{36}$/)
  await expect(
    page.getByRole("heading", { level: 1, name: `E2E ${slug}` })
  ).toBeVisible()
  await expect(page.getByText("Hasn't activated yet")).toBeVisible()
  await expect(page.getByText(/^Trial until/)).toBeVisible()
  await settle(page)
  await noSidewaysScroll(page)
  await expectAccessible(page)

  // The owner opens the school from the email.
  const token = await linkFromMail(email, /activate\?token=([A-Za-z0-9_-]+)/)
  const owner = await otherPage(browser, page)
  await owner.goto(onHost(slug, `/activate?token=${token}`))
  await expect(owner.getByText(email).first()).toBeVisible()

  await page.getByRole("button", { name: "Edit details" }).click()
  const edit = page.getByRole("dialog", { name: "Edit details" })
  await edit.getByLabel("School name").fill(`E2E ${slug} College`)
  await edit.getByLabel("Kind").selectOption("college")
  await expectAccessible(page)
  await edit.getByRole("button", { name: "Save" }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: `E2E ${slug} College` })
  ).toBeVisible()

  // Suspended, its pages are closed to everyone; restored, they open again.
  const setStatus = async (name: RegExp, check?: () => Promise<void>) => {
    await page.getByRole("button", { name: "Change status" }).click()
    const sheet = page.getByRole("dialog", { name: "Change status" })
    await sheet.getByRole("radio", { name }).click()
    await check?.()
    await sheet.getByRole("button", { name: "Change status" }).click()
    await expect(sheet).toBeHidden()
  }
  const isOpen = async () =>
    (await fetch(`${E2E.api}/public/organizations/by-slug?slug=${slug}`)).ok
  await setStatus(/^Suspended/, () => expectAccessible(page))
  await expect(page.getByText("Suspended", { exact: true })).toBeVisible()
  await expectAccessible(page)
  expect(await isOpen()).toBe(false)
  await setStatus(/^On trial/)
  await expect(page.getByText(/^Trial until/)).toBeVisible()
  expect(await isOpen()).toBe(true)
  await owner.context().close()
})

test("plans open for editing, and the job dashboard opens once", async ({
  page,
}) => {
  await signInAsSuperAdmin(page)
  await page.goto(adminUrl("/plans"))
  await settle(page)
  await noSidewaysScroll(page)
  await expectAccessible(page)
  // Looked at, not saved: plans are shared by every school of this stack.
  await page.getByRole("button", { name: "Edit Standard" }).click()
  const sheet = page.getByRole("dialog", { name: "Edit Standard" })
  await expect(
    sheet.getByRole("checkbox", { name: "Report cards" })
  ).toBeChecked()
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Cancel" }).click()

  await page.goto(adminUrl("/"))
  await settle(page)
  const opening = page.context().waitForEvent("page")
  await page.getByRole("button", { name: "Open the job dashboard" }).click()
  const board = await opening
  // Not "load": the board's fonts come from Google, which CI may not reach.
  await board.waitForURL(/\/api\/platform\/queues\/board\/?$/, {
    waitUntil: "domcontentloaded",
  })
  await expect(board).toHaveTitle(/School ERP queues/)
})
