import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F5 (doc/frontend-feature-plan.md 8): grading systems and class grading.

test("a grading system is made from a template, as the default", async ({
  page,
}) => {
  const school = await createSchool("grading")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/app/exams/grading"))
  await settle(page)

  // The first system is the default.
  await page.getByRole("button", { name: "Add system" }).click()
  const add = page.getByRole("dialog", { name: "Add grading system" })
  await add.getByRole("radio", { name: /^Bangladesh GPA 5.0/ }).click()
  await expect(add.getByLabel("Name")).toHaveValue("Bangladesh GPA 5.0")
  await expectAccessible(page)
  await add.getByRole("button", { name: "Add", exact: true }).click()
  const system = page.getByRole("region", { name: "Bangladesh GPA 5.0" })
  await expect(system.getByText("Default")).toBeVisible()
  await expect(system).toContainText("4th subject: points above 2 are added")
  await expectAccessible(page)
})

test("a system's grades and rules change", async ({ page }) => {
  const school = await createSchool("grading-edit")
  await ownerPage(page, school)
  await openSchool(page, school)
  await bff(page, "/grading-systems/templates/bd-gpa-5", {
    method: "POST",
    body: {},
  })
  await page.goto(school.url("/app/exams/grading"))
  await settle(page)
  const system = page.getByRole("region", { name: "Bangladesh GPA 5.0" })

  // A+ now starts at 90, so A runs up to 89.
  const actions = page.getByRole("button", {
    name: "Actions for Bangladesh GPA 5.0",
  })
  await actions.click()
  await page.getByRole("menuitem", { name: "Edit grades" }).click()
  const scale = page.getByRole("dialog", { name: /^Grades of/ })
  await scale.getByLabel("From %").first().fill("90")
  await expectAccessible(page)
  await scale.getByRole("button", { name: "Save" }).click()
  await expect(scale).toBeHidden()
  await expect(system.getByTitle("A: 70–89%")).toBeVisible()

  await actions.click()
  await page.getByRole("menuitem", { name: "Edit name and rules" }).click()
  const rules = page.getByRole("dialog", { name: /^Edit Bangladesh/ })
  await rules.getByRole("checkbox", { name: /Give grace marks/ }).click()
  await rules.getByLabel("At most in a subject").fill("3")
  await rules.getByLabel("At most in all").fill("5")
  await expectAccessible(page)
  await rules.getByRole("button", { name: "Save" }).click()
  await expect(rules).toBeHidden()
  await expect(system).toContainText(
    "Grace marks to pass: up to 3 in a subject, 5 in all"
  )
})

test("a class gets its own grading system, which then can't be deleted", async ({
  page,
}) => {
  const school = await createSchool("class-grading")
  await ownerPage(page, school)
  await openSchool(page, school)
  await seedSchool(page, [
    ["Class 1", 1, []],
    ["Class 9", 9, []],
  ])
  for (const code of ["bd-gpa-5", "gpa-4"]) {
    await bff(page, `/grading-systems/templates/${code}`, {
      method: "POST",
      body: {},
    })
  }
  await page.goto(school.url("/app/exams/grading"))
  await settle(page)
  await page.getByRole("tab", { name: "Classes" }).click()
  await page.getByLabel("Class 1").selectOption("GPA 4.0")
  await expect(page.getByText("Class 1: grading saved")).toBeVisible()
  await expectAccessible(page)
  await page.reload()
  await settle(page)
  await expect(page.getByLabel("Class 1").locator("option:checked")).toHaveText(
    "GPA 4.0"
  )
  await expect(page.getByLabel("Class 9").locator("option:checked")).toHaveText(
    "School default (Bangladesh GPA 5.0)"
  )

  // In use, so it stays.
  await page.getByRole("tab", { name: "Systems" }).click()
  await page.getByRole("button", { name: "Actions for GPA 4.0" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(confirm).toContainText("A class uses this system")
})
