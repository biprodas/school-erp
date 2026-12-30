import {
  createSchool,
  firstSignIn,
  openSchool,
  ownerPage,
  settle,
  uniquePhone,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

test("an owner copies a role, trims it and gives it to a teacher", async ({
  page,
  browser,
}) => {
  test.slow()
  const school = await createSchool("roles")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/app/admin/roles"))
  await settle(page)
  await expectAccessible(page)
  await page.screenshot({
    path: test.info().outputPath("roles.png"),
    fullPage: true,
  })

  await page.getByRole("link", { name: /^Accountant/ }).click()
  await page.getByRole("button", { name: "Copy role" }).click()
  const sheet = page.getByRole("dialog", { name: "Copy Accountant" })
  await sheet.getByLabel("Name").fill("Fee clerk")
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Create role" }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Fee clerk" })
  ).toBeVisible()

  // The clerk takes fees but keeps no expense vouchers.
  await page
    .getByRole("group", { name: "Expenses" })
    .getByRole("checkbox", { name: "Manage" })
    .click()
  const bar = page.getByRole("region", { name: "Unsaved changes" })
  await expect(bar).toContainText("1 change not saved")
  await expectAccessible(page)
  await page.screenshot({
    path: test.info().outputPath("role.png"),
    fullPage: true,
  })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0)
  await bar.getByRole("button", { name: "Save permissions" }).click()
  await expect(bar).toBeHidden()
  await page.reload()
  await expect(
    page
      .getByRole("group", { name: "Expenses" })
      .getByRole("checkbox", { name: "Manage" })
  ).not.toBeChecked()

  // Someone invited with it gets exactly those menus.
  await page.goto(school.url("/app/admin/users"))
  await settle(page)
  const phone = uniquePhone()
  await page.getByRole("button", { name: "Invite someone" }).click()
  const invite = page.getByRole("dialog", { name: "Invite someone" })
  await invite.getByLabel("Full name").fill("Karim Mia")
  await invite.getByLabel("Phone").fill(phone)
  await invite.getByRole("checkbox", { name: "Fee clerk" }).click()
  await invite.getByRole("button", { name: "Invite", exact: true }).click()
  const password = await page
    .getByRole("dialog", { name: "Invited" })
    .getByLabel("One-time password")
    .innerText()
  const context = await browser.newContext()
  const karim = await context.newPage()
  await firstSignIn(karim, school.origin, phone, password)
  await karim.goto(school.url("/app/fees/collect"))
  await settle(karim)
  await expect(karim.getByText("You can't see this")).toHaveCount(0)
  await karim.goto(school.url("/app/admin/roles"))
  await expect(karim.getByText("You can't see this")).toBeVisible()
  await context.close()

  // Each step is in the audit log, in words.
  await page.goto(school.url("/app/admin/audit-log"))
  await settle(page)
  const log = page.getByRole("main")
  await expect(log).toContainText("Karim Mia")
  await expectAccessible(page)
  await page.screenshot({
    path: test.info().outputPath("audit.png"),
    fullPage: true,
  })
  await page.getByLabel("What").selectOption("role.updated")
  await page.getByRole("button", { name: "Role changed" }).first().click()
  const entry = page.getByRole("dialog", { name: "Role changed" })
  await expect(entry).toContainText("Fee clerk")
  await expect(entry).toContainText("Expenses: Manage")
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("entry.png") })
  await entry.getByRole("button", { name: "Everything about this" }).click()
  await expect(
    page.getByRole("button", { name: "Role created" }).first()
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Signed in" })).toHaveCount(0)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0)

  // Deleting says who loses it.
  await page.goto(school.url("/app/admin/roles"))
  await page.getByRole("link", { name: /^Fee clerk/ }).click()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  const ask = page.getByRole("alertdialog")
  await expect(ask).toContainText("One person loses this role")
  await ask.getByRole("button", { name: "Delete" }).click()
  await expect(page).toHaveURL(/\/admin\/roles$/)
  await expect(page.getByRole("link", { name: /^Fee clerk/ })).toHaveCount(0)
})
