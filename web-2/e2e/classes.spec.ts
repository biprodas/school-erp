import {
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): classes with their sections in a
// session, sections added inline.

test("classes and sections are set up on one board", async ({ page }) => {
  const school = await createSchool("classes")
  await ownerPage(page, school)
  await openSchool(page, school)
  await seedSchool(page, [
    ["Class 6", 6, [["Rafiq", "Ahmed"]]],
    ["Class 7", 7, []],
  ])

  await page.goto(school.url("/dashboard/academics/classes"))
  await settle(page)
  const class6 = page.getByRole("list", { name: "Sections of Class 6" })
  await expect(class6.getByRole("listitem")).toHaveCount(1)
  await expectAccessible(page)

  // Inline: the next letter is suggested; a taken name is explained.
  const card6 = page.getByRole("listitem").filter({ has: class6 })
  await card6.getByRole("button", { name: "Add section" }).click()
  const name = page.getByLabel("Name of the new section of Class 6")
  await expect(name).toHaveValue("B")
  await name.fill("A")
  await name.press("Enter")
  await expect(
    card6.getByText("This class already has a section with this name.")
  ).toBeVisible()
  await name.fill("B")
  await name.press("Enter")
  await expect(page.getByText("Class 6 – B added")).toBeVisible()
  await expect(class6.getByRole("listitem")).toHaveCount(2)

  // Edit a section in the sheet.
  await page.getByRole("button", { name: "Section Class 6 – B" }).click()
  await page.getByRole("menuitem", { name: "Edit section" }).click()
  const sheet = page.getByRole("dialog", { name: "Edit Class 6 – B" })
  await sheet.getByLabel("Name").fill("Blue")
  await sheet.getByLabel("Seats (optional)").fill("40")
  await sheet.getByRole("button", { name: "Save changes" }).click()
  await expect(sheet).toBeHidden()
  await expect(
    page.getByRole("button", { name: "Section Class 6 – Blue" })
  ).toBeVisible()

  // A section with students can't be deleted; an empty one can.
  await page.getByRole("button", { name: "Section Class 6 – A" }).click()
  await page.getByRole("menuitem", { name: "Delete section" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Delete section" }).click()
  await expect(
    confirm.getByText(
      "Students are enrolled in this section, so it can't be deleted."
    )
  ).toBeVisible()
  await confirm.getByRole("button", { name: "Cancel" }).click()

  await page.getByRole("button", { name: "Section Class 6 – Blue" }).click()
  await page.getByRole("menuitem", { name: "Delete section" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete section" })
    .click()
  await expect(page.getByText("Section deleted")).toBeVisible()
  await expect(class6.getByRole("listitem")).toHaveCount(1)

  // Add a class; it lists in level order.
  await page.getByRole("button", { name: "Add class" }).click()
  const add = page.getByRole("dialog", { name: "Add a class" })
  await add.getByLabel("Name").fill("Class 8")
  await add.getByLabel("Level (optional)").fill("8")
  await add.getByRole("button", { name: "Add class" }).click()
  await expect(add).toBeHidden()
  await expect(page.getByText("Class added")).toBeVisible()
  // Direct children: the class cards, not the section chips inside them.
  await expect(
    page.getByRole("list", { name: "Classes" }).locator(":scope > li")
  ).toHaveCount(3)
})
