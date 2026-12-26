import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): effective-dated teacher
// assignments, and their history keeping a subject in the curriculum.

test("teachers are assigned, handed over and ended, with history kept", async ({
  page,
}) => {
  const school = await createSchool("teachers")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, []]])
  const { id: mathsId } = await bff<{ id: string }>(page, "/subjects", {
    method: "POST",
    body: { name: "Mathematics" },
  })
  await bff(page, "/class-subjects", {
    method: "POST",
    body: {
      classId: seeded.classes["Class 6"],
      subjectId: mathsId,
      academicYearId: seeded.yearId,
    },
  })
  for (const firstName of ["Rahman", "Karim"]) {
    await bff(page, "/employees", {
      method: "POST",
      body: { firstName, lastName: "Teacher" },
    })
  }

  await page.goto(school.url("/dashboard/academics/teachers"))
  await settle(page)
  await expect(page.getByText("No class teacher yet.")).toBeVisible()

  // Toasts are dialogs too: find the sheet by its title.
  const assign = async (button: string, title: string, teacher: string) => {
    await page.getByRole("button", { name: button }).click()
    const sheet = page.getByRole("dialog", { name: title })
    await sheet.getByRole("combobox", { name: /Teacher/ }).fill(teacher)
    await page.getByRole("option", { name: new RegExp(teacher) }).click()
    await sheet
      .getByRole("button", { name: /Assign|Hand over|End assignment/ })
      .click()
    await expect(sheet).toBeHidden()
  }

  await assign(
    "Assign class teacher",
    "Class teacher for Class 6 – A",
    "Rahman"
  )
  const classTeachers = page.getByRole("list", {
    name: "Class teachers of Class 6 – A",
  })
  await expect(classTeachers).toContainText("Rahman Teacher")
  await expect(classTeachers).toContainText("Primary")

  await assign(
    "Assign a teacher for Mathematics",
    "Mathematics teacher for Class 6 – A",
    "Rahman"
  )
  const subjects = page.getByRole("list", {
    name: "Subject teachers of Class 6 – A",
  })
  await expect(subjects).toContainText("Rahman Teacher")
  await expectAccessible(page)

  // Hand Mathematics to Karim from today: Rahman's row becomes history.
  await page
    .getByRole("button", { name: "Actions for Rahman Teacher (Mathematics)" })
    .click()
  await page.getByRole("menuitem", { name: "Hand over" }).click()
  const handover = page.getByRole("dialog", {
    name: "Hand over from Rahman Teacher",
  })
  await handover.getByRole("combobox", { name: "New teacher" }).fill("Karim")
  await page.getByRole("option", { name: /Karim/ }).click()
  await handover.getByRole("button", { name: "Hand over" }).click()
  await expect(handover).toBeHidden()
  await expect(subjects).toContainText("Karim Teacher")
  await expect(subjects).not.toContainText("Rahman Teacher")
  const history = page.getByRole("list", { name: "Earlier assignments" })
  await expect(history).toContainText("Rahman Teacher – Mathematics")

  // End the class teacher's assignment.
  await page.getByRole("button", { name: "Actions for Rahman Teacher" }).click()
  await page.getByRole("menuitem", { name: "End" }).click()
  await page
    .getByRole("dialog", { name: "End Rahman Teacher's assignment" })
    .getByRole("button", { name: "End assignment" })
    .click()
  await expect(page.getByText("No class teacher yet.")).toBeVisible()
  await expect(history).toContainText("Rahman Teacher – Class teacher")

  // That history keeps Mathematics in the curriculum.
  await page.goto(school.url("/dashboard/academics/curriculum"))
  await settle(page)
  await page.getByRole("button", { name: "Actions for Mathematics" }).click()
  await page.getByRole("menuitem", { name: "Remove from class" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Remove from class" }).click()
  await expect(
    confirm.getByText(/Teachers have been assigned to this subject/)
  ).toBeVisible()
})
