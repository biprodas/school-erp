import { readFile } from "node:fs/promises"

import { createSchool, openSchool, ownerPage, settle } from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

test("an owner exports the school's data and downloads it", async ({
  page,
}) => {
  const school = await createSchool("export")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/app/settings/export"))
  await expect(page.getByText("Nothing has been exported yet.")).toBeVisible()
  await page.getByRole("button", { name: "Export all data" }).click()
  const list = page.getByRole("list", { name: "Latest exports" })
  await expect(list).toContainText(/\d+ spreadsheets, [\d,]+ rows/, {
    timeout: 60_000,
  })
  await settle(page)
  await expectAccessible(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0)
  await page.screenshot({
    path: test.info().outputPath("export.png"),
    fullPage: true,
  })

  const downloading = page.waitForEvent("download")
  await list.getByRole("button", { name: /^Download/ }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(/-export-.*\.zip$/)
  const zip = (await readFile(await file.path())).toString("latin1")
  expect(zip.startsWith("PK")).toBe(true)
  expect(zip).toContain("members.csv")

  await page.goto(school.url("/app/admin/audit-log"))
  await expect(
    page
      .getByRole("main")
      .getByRole("button", { name: /Data exported/ })
      .first()
  ).toBeVisible()
})
