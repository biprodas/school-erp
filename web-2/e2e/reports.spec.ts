import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  schoolDay,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

test("the reports page leads to each report, and one exports to Excel", async ({
  page,
}) => {
  const school = await createSchool("reports")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Rafi", "Ahmed"]]]])
  const roster = await bff<{ students: { enrollmentId: string }[] }>(
    page,
    `/attendance/sections/${seeded.sections["Class 6"]}?date=${schoolDay()}`
  )
  await bff(
    page,
    `/attendance/sections/${seeded.sections["Class 6"]}?date=${schoolDay()}`,
    {
      method: "PUT",
      body: {
        records: [
          {
            enrollmentId: roster.students[0].enrollmentId,
            status: "absent",
          },
        ],
      },
    }
  )

  await page.goto(school.url("/app/reports"))
  await settle(page)
  await expectAccessible(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0)
  await page.screenshot({
    path: test.info().outputPath("reports.png"),
    fullPage: true,
  })

  // Every link opens on its own tab or page, not a missing one.
  const main = page.getByRole("main")
  const hrefs = await main
    .getByRole("region")
    .getByRole("link")
    .evaluateAll((links) => links.map((a) => a.getAttribute("href")!))
  expect(hrefs).toHaveLength(14)
  for (const href of hrefs) {
    await page.goto(school.url(href))
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible()
    const wanted = new URL(school.url(href)).searchParams
    if (wanted.has("tab") || wanted.has("report")) {
      await expect(main.getByRole("tab", { selected: true })).not.toHaveText(
        /^(The day|Due list|Dues)$/
      )
    }
  }

  await page.goto(school.url("/app/reports"))
  await main.getByRole("link", { name: /Low attendance/ }).click()
  await expect(main.getByRole("link", { name: /Rafi Ahmed/ })).toBeVisible()
  await main.getByRole("button", { name: "Export Excel" }).click()
  const download = page.getByRole("button", { name: "Download", exact: true })
  await expect(download).toBeVisible({ timeout: 60_000 })
  const downloading = page.waitForEvent("download")
  await download.click()
  expect((await downloading).suggestedFilename()).toMatch(/\.xlsx$/)
})
