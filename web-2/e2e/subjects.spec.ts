import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): the school's subjects.

test("subjects are added, filtered, and kept while a curriculum uses them", async ({
  page,
}) => {
  const school = await createSchool("subjects")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, []]])

  await page.goto(school.url("/dashboard/academics/subjects"))
  await settle(page)
  await expect(page.getByText("No subjects yet")).toBeVisible()

  const add = async (name: string, type?: string) => {
    await page.getByRole("button", { name: "Add subject" }).first().click()
    const sheet = page.getByRole("dialog", { name: "Add a subject" })
    await sheet.getByLabel("Name").fill(name)
    if (type) await sheet.getByLabel("Type").selectOption(type)
    await sheet.getByRole("button", { name: "Add subject" }).click()
    return sheet
  }
  await expect(await add("Mathematics")).toBeHidden()
  await expect(await add("Drawing", "activity")).toBeHidden()
  await expect(page.getByText("1–2 of 2")).toBeVisible()
  await expectAccessible(page)

  // A taken name is explained in the sheet.
  const again = await add("Mathematics")
  await expect(
    again.getByText("A subject with this name already exists.")
  ).toBeVisible()
  await again.getByRole("button", { name: "Cancel" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard" })
    .click()
  await expect(again).toBeHidden()

  await page.getByLabel("Type").selectOption("activity")
  await expect(page.getByText("1–1 of 1")).toBeVisible()
  await page.getByLabel("Type").selectOption("")

  // Mathematics joins Class 6's curriculum: it can't be deleted then.
  const subjects = await bff<{ id: string; name: string }[]>(page, "/subjects")
  await bff(page, "/class-subjects", {
    method: "POST",
    body: {
      classId: seeded.classes["Class 6"],
      subjectId: subjects.find((s) => s.name === "Mathematics")!.id,
      academicYearId: seeded.yearId,
    },
  })
  await page.getByRole("button", { name: "Actions for Mathematics" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(
    confirm.getByText(/A class curriculum uses this subject/)
  ).toBeVisible()
  await confirm.getByRole("button", { name: "Cancel" }).click()

  await page.getByRole("button", { name: "Actions for Drawing" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(page.getByText("Subject deleted")).toBeVisible()
  await expect(page.getByText("1–1 of 1")).toBeVisible()
})
