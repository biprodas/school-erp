import { createSchool, openSchool, ownerPage, settle } from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

/** 1×1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

test("an owner sets up the school's profile, dates and numbers", async ({
  page,
}) => {
  test.slow()
  const school = await createSchool("settings")
  await ownerPage(page, school)
  await openSchool(page, school)
  const shot = (name: string) =>
    page.screenshot({
      path: test.info().outputPath(`${name}.png`),
      fullPage: true,
    })
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(0)

  await page.goto(school.url("/app/settings"))
  await settle(page)
  await expectAccessible(page)
  await fits()
  await shot("settings")

  await page.getByRole("link", { name: /^School profile/ }).click()
  await page.getByLabel("EIIN", { exact: true }).fill("108000")
  await page.getByLabel("House and road").fill("12 Mirpur Road")
  await page.getByLabel("Website", { exact: true }).fill("ideal.edu.bd")
  await page.getByLabel("School colour").fill("#1d4ed8")
  await page.getByLabel("Motto under the name").fill("Knowledge is light")
  await page
    .getByLabel("Principal's signature: add an image")
    .setInputFiles({ name: "sign.png", mimeType: "image/png", buffer: PNG })
  await expect(page.getByAltText("Principal's signature")).toBeVisible()
  // A leaving toast has a hidden but focusable close button.
  await expect(page.getByText("Signature saved")).toHaveCount(0)
  const bar = page.getByRole("region", { name: "Unsaved changes" })
  await expect(bar).toBeVisible()
  await settle(page)
  await expectAccessible(page)
  await fits()
  await shot("profile")
  await bar.getByRole("button", { name: "Save changes" }).click()
  await expect(bar).toBeHidden()
  await page.reload()
  await expect(page.getByLabel("EIIN", { exact: true })).toHaveValue("108000")
  await expect(page.getByLabel("Website", { exact: true })).toHaveValue(
    "https://ideal.edu.bd"
  )

  await page.goto(school.url("/app/settings/locale"))
  await page.getByLabel("How dates are written").selectOption("D MMM YYYY")
  await page.getByRole("checkbox", { name: "Saturday" }).click()
  await settle(page)
  await expectAccessible(page)
  await fits()
  await shot("locale")
  await bar.getByRole("button", { name: "Save changes" }).click()
  await expect(bar).toBeHidden()

  await page.goto(school.url("/app/settings/numbering"))
  await page.getByRole("button", { name: "Change: Receipt" }).click()
  const sheet = page.getByRole("dialog", { name: "Receipt" })
  await sheet.getByLabel("Pattern").fill("MR/")
  await sheet.getByRole("button", { name: /^Short year/ }).click()
  await sheet.getByRole("button", { name: /^Running number/ }).click()
  await expect(sheet.getByRole("status")).toHaveText(/^MR\/\d\d0042$/)
  await settle(page)
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("pattern.png") })
  await sheet.getByRole("button", { name: "Save changes" }).click()
  await expect(sheet).toBeHidden()
  // A leaving toast has a hidden but focusable close button.
  await expect(page.getByText("Settings saved")).toHaveCount(0)
  await expect(page.getByRole("list", { name: "Numbering" })).toContainText(
    /MR\/\d\d0042/
  )
  await settle(page)
  await expectAccessible(page)
  await fits()
  await shot("numbering")

  // The change is in the audit log, in words.
  await page.goto(school.url("/app/admin/audit-log"))
  await page
    .getByRole("main")
    .getByRole("button", { name: /Settings/ })
    .first()
    .click()
  const entry = page.getByRole("dialog")
  await expect(entry).toContainText("Numbering")
  await expect(entry).toContainText("MR/{YY}{SEQ:4}")
  await page.screenshot({ path: test.info().outputPath("audit.png") })
})

test("an owner decides how the school works and moves its address", async ({
  page,
}) => {
  test.slow()
  const school = await createSchool("rules")
  await ownerPage(page, school)
  await openSchool(page, school)
  const bar = page.getByRole("region", { name: "Unsaved changes" })
  /** Looks at the page, then saves it. */
  const check = async (name: string, save = true) => {
    await expect(page.getByText("Settings saved")).toHaveCount(0)
    await settle(page)
    await expectAccessible(page)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
    ).toBeLessThanOrEqual(0)
    await page.screenshot({
      path: test.info().outputPath(`${name}.png`),
      fullPage: true,
    })
    if (!save) return
    await bar.getByRole("button", { name: "Save changes" }).click()
    await expect(bar).toBeHidden()
  }

  await page.goto(school.url("/app/settings/portal"))
  await page.getByLabel("From class level").fill("8")
  await check("portal")

  await page.goto(school.url("/app/settings/portal"))
  await expect(page.getByLabel("From class level")).toHaveValue("8")
  await page.goto(school.url("/app/settings/attendance"))
  await page.getByLabel("Attendance is taken").selectOption("period")
  await page.getByLabel("Days until it locks").fill("3")
  await check("attendance")

  await page.goto(school.url("/app/settings/results"))
  await page
    .getByRole("switch", { name: "Have marks checked before approval" })
    .click()
  await page.getByRole("button", { name: "Add another" }).click()
  await page
    .getByLabel("Signature", { exact: true })
    .last()
    .selectOption("principal")
  await check("results")

  await page.goto(school.url("/app/settings/notifications"))
  await page.getByRole("switch", { name: "A fee is overdue: Email" }).click()
  await check("notifications")

  await page.goto(school.url("/app/settings/security"))
  await page
    .getByLabel("Sign people out when they haven't used it")
    .selectOption({ label: "After 8 hours" })
  await check("security")

  await page.goto(school.url("/app/settings"))
  const main = page.getByRole("main")
  await expect(main.getByRole("link", { name: /^Attendance/ })).toContainText(
    "Every period · locks after 3 days"
  )
  await expect(main.getByRole("link", { name: /^Security/ })).toContainText(
    "After 8 hours"
  )
  await check("rules-overview", false)

  // Moving the address: everyone signs in again there, the old one leads on.
  await page.goto(school.url("/app/settings/address"))
  const old = new URL(page.url())
  const next = `${old.hostname.split(".")[0]}-new`
  await page.getByLabel("New address").fill(next)
  await expect(page.getByText(/ is free/)).toBeVisible()
  await check("address", false)
  await page.getByRole("button", { name: "Change address" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toContainText(next)
  await settle(page)
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("address-ask.png") })
  await dialog.getByRole("button", { name: "Change address" }).click()
  await page.waitForURL((url) => url.hostname.startsWith(`${next}.`))
  await expect(page).toHaveURL(/\/login/)
  await page.goto(old.origin)
  await page.waitForURL((url) => url.hostname.startsWith(`${next}.`))
})
