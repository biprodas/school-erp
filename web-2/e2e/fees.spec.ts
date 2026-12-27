import {
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F4 (doc/frontend-feature-plan.md 7): what the school charges.

test("fee heads, a class's fees and the billing days are set up", async ({
  page,
}) => {
  const school = await createSchool("fees")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Rafi", "Ahmed"]]]])

  // A monthly head.
  await page.goto(school.url("/app/fees/setup"))
  await settle(page)
  await page.getByRole("button", { name: "Add fee head" }).click()
  const headSheet = page.getByRole("dialog", { name: "Add fee head" })
  await headSheet.getByLabel("Name", { exact: true }).fill("Tuition")
  await headSheet.getByRole("button", { name: "Add", exact: true }).click()
  const heads = page.getByRole("list", { name: "Fee heads" })
  await expect(heads).toContainText("Tuition")
  await expect(heads).toContainText("Monthly")
  await expectAccessible(page)

  // Class 6 pays ৳1,500.50 a month.
  await page.goto(
    school.url(
      `/app/fees/setup?tab=structures&session=${seeded.yearId}&class=${seeded.classes["Class 6"]}`
    )
  )
  await settle(page)
  await page.getByRole("button", { name: "Add class fees" }).click()
  const sheet = page.getByRole("dialog", { name: "Add class fees" })
  await sheet.getByLabel("Name", { exact: true }).fill("Class 6 fees")
  await sheet
    .getByLabel("Fee head")
    .selectOption({ label: "Tuition · Monthly" })
  await sheet.getByLabel("Amount (৳)").fill("1,500.50")
  await expect(sheet.getByText("Total: ৳1,500.50")).toBeVisible()
  await sheet.getByRole("button", { name: "Add", exact: true }).click()
  const fees = page.getByRole("list", { name: "Class fees" })
  await expect(fees).toContainText("Class 6 fees")
  await expect(fees).toContainText("৳1,500.50")
  await expectAccessible(page)

  // Invoices are made on the 5th and fall due on the 15th.
  await page.getByRole("tab", { name: "Billing days" }).click()
  const billing = page.getByLabel("Billing day", { exact: true })
  await expect(billing).not.toHaveValue("")
  await billing.fill("5")
  await page.getByLabel("Due day").fill("15")
  await page.getByRole("button", { name: "Save billing days" }).click()
  await expect(page.getByText("Billing days saved")).toBeVisible()
  await page.reload()
  await settle(page)
  await expect(page.getByLabel("Due day")).toHaveValue("15")
  await expectAccessible(page)
})
