import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): a class's curriculum in a session,
// with assessed parts and the subject groups it offers.

test("a class's curriculum is set up with parts, groups and changes", async ({
  page,
}) => {
  const school = await createSchool("curriculum")
  await ownerPage(page, school)
  await openSchool(page, school)
  await seedSchool(page, [["Class 9", 9, []]])
  for (const name of ["Physics", "Chemistry"]) {
    await bff(page, "/subjects", { method: "POST", body: { name } })
  }

  await page.goto(school.url("/dashboard/academics/curriculum"))
  await settle(page)
  await expect(
    page.getByText("Class 9 has no subjects in this session")
  ).toBeVisible()

  const addSubject = async (name: string, parts: [string, string][] = []) => {
    await page.getByRole("button", { name: "Add subject" }).click()
    const sheet = page.getByRole("dialog", {
      name: "Add a subject to Class 9",
    })
    await sheet.getByRole("combobox", { name: "Subject" }).click()
    await page.getByRole("option", { name: new RegExp(name) }).click()
    for (const [index, [kind, full]] of parts.entries()) {
      await sheet.getByRole("button", { name: "Add part" }).click()
      await sheet
        .getByLabel(`Part ${index + 1}`, { exact: true })
        .selectOption(kind)
      await sheet.locator(`#cs-part-${index}-full`).fill(full)
    }
    await sheet.getByRole("button", { name: "Add subject" }).click()
    return sheet
  }

  await expect(
    await addSubject("Physics", [
      ["cq", "75"],
      ["mcq", "25"],
    ])
  ).toBeHidden()
  const subjects = page.getByRole("list", { name: "Subjects of Class 9" })
  await expect(subjects).toContainText("CQ 75 · MCQ 25 · Full 100")
  await expectAccessible(page)

  // The same subject twice is explained.
  const again = await addSubject("Physics")
  await expect(
    again.getByText("Class 9 already has this subject in this session.")
  ).toBeVisible()
  await again.getByRole("button", { name: "Cancel" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard" })
    .click()
  await expect(again).toBeHidden()

  // Edit: one part of 100 instead of two.
  await page.getByRole("button", { name: "Actions for Physics" }).click()
  await page.getByRole("menuitem", { name: "Edit" }).click()
  const edit = page.getByRole("dialog", { name: "Physics in Class 9" })
  await edit.getByRole("button", { name: "Remove part 2" }).click()
  await edit.locator("#cs-part-0-full").fill("100")
  await edit.getByRole("button", { name: "Save changes" }).click()
  await expect(edit).toBeHidden()
  await expect(subjects).toContainText("CQ 100 · Full 100")

  // Offer a new group, then stop offering it.
  const groups = page.getByRole("region", { name: "Groups Class 9 offers" })
  await groups.getByRole("button", { name: "New group" }).click()
  await groups.getByLabel("Name of the new group").fill("Science")
  await groups.getByRole("button", { name: "Offer" }).click()
  await expect(
    groups.getByRole("button", { name: "Stop offering Science" })
  ).toBeVisible()
  await groups.getByRole("button", { name: "Stop offering Science" }).click()
  await expect(
    groups.getByText("No groups offered.", { exact: false })
  ).toBeVisible()

  // Remove a subject from the class.
  await expect(await addSubject("Chemistry")).toBeHidden()
  await page.getByRole("button", { name: "Actions for Chemistry" }).click()
  await page.getByRole("menuitem", { name: "Remove from class" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove from class" })
    .click()
  await expect(
    page.getByText("Subject removed from the curriculum")
  ).toBeVisible()
  await expect(subjects.locator(":scope > li")).toHaveCount(1)
})
