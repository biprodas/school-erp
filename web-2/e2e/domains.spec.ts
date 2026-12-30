import { createSchool, openSchool, ownerPage, settle } from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// Real DNS can't be set up here, so a domain stays waiting; what follows a
// passing check is in backend/test/domain-settings.e2e-spec.ts and
// src/proxy.test.ts.
test("an owner adds a domain, checks it and removes it", async ({ page }) => {
  const school = await createSchool("domains")
  await ownerPage(page, school)
  await openSchool(page, school)
  const look = async (name: string) => {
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
  }

  await page.goto(school.url("/app/settings/domains"))
  await expect(page.getByText("No domains yet")).toBeVisible()
  const field = page.getByLabel("Domain", { exact: true })
  await field.fill("ideal-school.test")
  await page.getByRole("button", { name: "Add domain" }).click()
  await expect(page.getByText(/Add a name in front/)).toBeVisible()
  await look("empty")

  const host = `erp.${school.slug}.test`
  await field.fill(`https://${host}/login`)
  await page.getByRole("button", { name: "Add domain" }).click()
  const card = page.getByRole("list", { name: "Domains" })
  await expect(card).toContainText(host)
  await expect(card).toContainText(`_school-verify.${host}`)
  await expect(card).toContainText("Waiting for records")
  await page.getByRole("button", { name: "Check now" }).click()
  await expect(card.getByText("Not found", { exact: true })).toHaveCount(2)
  await look("waiting")

  await page.getByRole("button", { name: `Remove ${host}` }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove" })
    .click()
  await expect(page.getByText("No domains yet")).toBeVisible()

  await page.goto(school.url("/app/admin/audit-log"))
  const log = page.getByRole("main")
  await expect(
    log.getByRole("button", { name: /Domain removed/ }).first()
  ).toBeVisible()
  await expect(
    log.getByText(host).filter({ visible: true }).first()
  ).toBeVisible()
})
