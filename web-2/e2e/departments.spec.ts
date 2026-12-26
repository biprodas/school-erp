import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F0 (doc/frontend-feature-plan.md 3): the first list on DataTable.
// Paging and filters live in the URL, so they survive a reload and Back.

test("departments page through, filter, and keep both in the URL", async ({
  page,
}) => {
  const school = await createSchool("dept")
  await ownerPage(page, school)
  await openSchool(page, school)
  for (let i = 1; i <= 25; i++) {
    await bff(page, "/departments", {
      method: "POST",
      body: {
        name: `Department ${String(i).padStart(2, "0")}`,
        code: `D${i}`,
        isActive: i > 3,
      },
    })
  }

  await page.goto(school.url("/dashboard/staff/departments"))
  await settle(page)
  await expect(
    page.getByRole("heading", { level: 1, name: "Departments" })
  ).toBeVisible()
  await expect(page.getByText("1–20 of 25")).toBeVisible()
  await expectAccessible(page)

  await page.getByRole("button", { name: "Next page" }).click()
  await expect(page).toHaveURL(/[?&]page=2/)
  await expect(page.getByText("21–25 of 25")).toBeVisible()

  await page.reload()
  await expect(page.getByText("21–25 of 25")).toBeVisible()

  await page.getByLabel("Rows").selectOption("50")
  await expect(page).toHaveURL(/[?&]limit=50/)
  await expect(page).not.toHaveURL(/[?&]page=/)
  await expect(page.getByText("1–25 of 25")).toBeVisible()

  await page.getByLabel("Status").selectOption("inactive")
  await expect(page).toHaveURL(/[?&]status=inactive/)
  await expect(page.getByText("1–3 of 3")).toBeVisible()

  await page.goBack()
  await expect(page).not.toHaveURL(/status=/)
  await expect(page.getByText("1–25 of 25")).toBeVisible()
  await expect(page.getByLabel("Status")).toHaveValue("")
})
