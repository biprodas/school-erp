import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
  uniquePhone,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F2 (doc/frontend-feature-plan.md 5): the student directory, with each
// row's class, section, roll and primary guardian, and URL filters.

test("the directory finds students by name, guardian phone and section", async ({
  page,
}) => {
  const school = await createSchool("students")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [
    [
      "Class 6",
      6,
      [
        ["Rafi", "Ahmed"],
        ["Nusrat", "Jahan"],
      ],
    ],
    ["Class 7", 7, [["Tanvir", "Hasan"]]],
  ])
  const phone = uniquePhone()
  await bff(
    page,
    `/students/${seeded.students["Rafi Ahmed"].studentId}/guardians`,
    {
      method: "POST",
      body: {
        createGuardian: { name: "Karim Ahmed", phone },
        relation: "father",
        isPrimary: true,
      },
    }
  )

  await page.goto(school.url("/app/students"))
  await settle(page)
  const main = page.getByRole("main")
  await expect(main).toContainText("Rafi Ahmed")
  await expect(main).toContainText("Class 6 – A")
  await expect(main).toContainText("Karim Ahmed")
  await expectAccessible(page)

  // A guardian's phone finds their child.
  await page.getByRole("searchbox", { name: "Search students" }).fill(phone)
  await expect(main).toContainText("Rafi Ahmed")
  await expect(main).not.toContainText("Nusrat Jahan")
  await expect(page).toHaveURL(/q=/)

  // The class filter, kept in the URL.
  await page.getByRole("searchbox", { name: "Search students" }).fill("")
  await expect(main).toContainText("Tanvir Hasan")
  await page.getByRole("combobox", { name: "Class" }).fill("Class 7")
  await page.getByRole("option", { name: /Class 7/ }).click()
  await expect(main).toContainText("Tanvir Hasan")
  await expect(main).not.toContainText("Rafi Ahmed")
  await expect(page).toHaveURL(/class=/)

  // A row opens the student's page.
  await page.getByRole("link", { name: "Tanvir Hasan" }).first().click()
  await expect(page).toHaveURL(
    new RegExp(`/app/students/${seeded.students["Tanvir Hasan"].studentId}$`)
  )
})
