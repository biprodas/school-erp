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

test("a student is admitted in steps, linking a guardian already on file", async ({
  page,
}) => {
  const school = await createSchool("admit")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Rafi", "Ahmed"]]]])
  const fatherPhone = uniquePhone()
  await bff(
    page,
    `/students/${seeded.students["Rafi Ahmed"].studentId}/guardians`,
    {
      method: "POST",
      body: {
        createGuardian: { name: "Karim Ahmed", phone: fatherPhone },
        relation: "father",
        isPrimary: true,
      },
    }
  )

  await page.goto(school.url("/app/students/new"))
  await settle(page)
  await page.getByLabel("First name").fill("Rina")
  await page.getByLabel("Last name").press("Enter")
  // A step doesn't move on without its required fields.
  await expect(page.getByText("Fill this in").first()).toBeVisible()
  await page.getByLabel("Last name").fill("Ahmed")
  await page.getByLabel("Last name").press("Enter")

  await expect(
    page.getByRole("heading", { name: "Class and section" })
  ).toBeVisible()
  await page.getByRole("combobox", { name: "Class" }).fill("Class 6")
  await page.getByRole("option", { name: /Class 6/ }).click()
  await page.getByRole("combobox", { name: "Section" }).click()
  await page.getByRole("option", { name: "A" }).click()
  await page.getByLabel("Roll (optional)").fill("5")
  await page.getByRole("button", { name: "Next", exact: true }).click()

  // Rafi's father is on file: his phone links him.
  await expect(page.getByRole("heading", { name: "Guardians" })).toBeVisible()
  await page.locator("#admit-guardians-0-phone").fill(fatherPhone)
  await page.locator("#admit-guardians-0-phone").blur()
  await expect(
    page.getByText("Karim Ahmed is already a guardian at this school")
  ).toBeVisible()
  await page.getByRole("button", { name: "Add guardian" }).click()
  await page.locator("#admit-guardians-1-name").fill("Mina Ahmed")
  await page.locator("#admit-guardians-1-phone").fill(uniquePhone())
  await page.getByRole("radio").nth(1).check()
  await expectAccessible(page)
  await page.getByRole("button", { name: "Next", exact: true }).click()

  await expect(
    page.getByRole("heading", { name: "More details (optional)" })
  ).toBeVisible()
  await page.getByRole("button", { name: "Admit student" }).click()
  await expect(page).toHaveURL(/\/app\/students\/[0-9a-f-]{36}$/)
  await expect(page.getByText(/Admitted with student ID/)).toBeVisible()

  const [rina] = await bff<
    {
      placement: { className: string; rollNo: string }
      primaryGuardian: { name: string }
    }[]
  >(page, "/students?q=Rina")
  expect(rina.placement).toMatchObject({ className: "Class 6", rollNo: "5" })
  expect(rina.primaryGuardian.name).toBe("Mina Ahmed")
})
