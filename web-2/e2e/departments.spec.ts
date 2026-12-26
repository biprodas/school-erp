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

test("departments are added, edited and deleted through the sheet", async ({
  page,
}) => {
  const school = await createSchool("deptcrud")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/dashboard/staff/departments"))
  await settle(page)

  // Empty list: add from the empty state.
  await page.getByRole("button", { name: "Add department" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Add a department" })
  await sheet.getByLabel("Name").fill("Science")
  await sheet.getByLabel("Code (optional)").fill("SCI")
  await sheet.getByRole("button", { name: "Add department" }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText("Department added")).toBeVisible()
  await expect(page.getByText("1–1 of 1")).toBeVisible()

  // The same name again: the backend's code becomes the form's message.
  await page.getByRole("button", { name: "Add department" }).first().click()
  await sheet.getByLabel("Name").fill("Science")
  await sheet.getByRole("button", { name: "Add department" }).click()
  await expect(
    sheet.getByText("A department with this name already exists.")
  ).toBeVisible()
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Cancel" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard" })
    .click()
  await expect(sheet).toBeHidden()

  // Edit from the row's menu.
  await page.getByRole("button", { name: "Actions for Science" }).click()
  await page.getByRole("menuitem", { name: "Edit" }).click()
  const edit = page.getByRole("dialog", { name: "Edit department" })
  await expect(edit.getByLabel("Name")).toHaveValue("Science")
  await edit.getByLabel("Name").fill("Natural Science")
  await edit.getByRole("button", { name: "Save changes" }).click()
  await expect(edit).toBeHidden()
  await expect(
    page.getByText("Natural Science").locator("visible=true").first()
  ).toBeVisible()

  // Delete, after confirming.
  await page
    .getByRole("button", { name: "Actions for Natural Science" })
    .click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(page.getByText("Department deleted")).toBeVisible()
  await expect(page.getByText("No departments yet")).toBeVisible()
})
