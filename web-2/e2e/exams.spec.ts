import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"
import type { Page } from "@playwright/test"

// F5 (doc/frontend-feature-plan.md 8): exams from setup to results.

/**
 * A school whose Class 9 studies Bangla (written) and Physics (CQ and
 * MCQ), with one student; Class 10 has no curriculum.
 */
async function examSchool(page: Page, name: string) {
  const school = await createSchool(name)
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [
    ["Class 9", 9, [["Nusrat", "Jahan"]]],
    ["Class 10", 10, []],
  ])
  for (const [name, components] of [
    ["Bangla", [{ component: "written", fullMarks: 100 }]],
    [
      "Physics",
      [
        { component: "cq", fullMarks: 70, passMarks: 23 },
        { component: "mcq", fullMarks: 30, passMarks: 10 },
      ],
    ],
  ] as const) {
    const { id: subjectId } = await bff<{ id: string }>(page, "/subjects", {
      method: "POST",
      body: { name },
    })
    await bff(page, "/class-subjects", {
      method: "POST",
      body: {
        classId: seeded.classes["Class 9"],
        academicYearId: seeded.yearId,
        subjectId,
        components,
      },
    })
  }
  return { school, seeded }
}

/** The same school with a half-yearly exam that Class 9 sits. */
async function schoolWithExam(page: Page, name: string) {
  const { school, seeded } = await examSchool(page, name)
  const { id } = await bff<{ id: string }>(page, "/exams", {
    method: "POST",
    body: { academicYearId: seeded.yearId, name: "Half-yearly exam" },
  })
  await bff(page, `/exams/${id}/subjects`, {
    method: "POST",
    body: { classIds: [seeded.classes["Class 9"]] },
  })
  await page.goto(school.url(`/app/exams/${id}`))
  await settle(page)
  return { school, examId: id }
}

test("an exam is added from its type and takes its classes' subjects", async ({
  page,
}) => {
  const { school } = await examSchool(page, "exams")

  // A type with its usual weight.
  await page.goto(school.url("/app/exams"))
  await settle(page)
  await page.getByRole("button", { name: "Exam types" }).click()
  const types = page.getByRole("dialog", { name: "Exam types" })
  await types.getByRole("button", { name: "Add exam type" }).click()
  const typeForm = page.getByRole("dialog", { name: "Add exam type" })
  await typeForm.getByLabel("Name").fill("Half-yearly")
  await typeForm.getByLabel("Usual weight (%)").fill("30")
  await typeForm.getByRole("button", { name: "Add", exact: true }).click()
  await expect(types.getByRole("list")).toContainText("Weight 30%")
  await expectAccessible(page)
  await page.keyboard.press("Escape")
  await expect(types).toBeHidden()

  // The exam takes the type's name and weight, and opens.
  await page.getByRole("button", { name: "Add exam" }).first().click()
  const form = page.getByRole("dialog", { name: "Add exam" })
  await form.getByLabel("Type (optional)").selectOption("Half-yearly")
  await expect(form.getByLabel("Weight (%)")).toHaveValue("30")
  await form.getByLabel("Name").fill("Half-yearly exam")
  await form.getByRole("button", { name: "Add", exact: true }).click()
  await page.waitForURL(/\/app\/exams\/[0-9a-f-]{36}$/)
  await expect(
    page.getByRole("heading", { name: /Half-yearly exam/ })
  ).toBeVisible()

  // Class 9's subjects come from its curriculum; Class 10 has none.
  await page.getByRole("button", { name: "Add classes" }).click()
  const classes = page.getByRole("dialog", { name: "Add classes" })
  await classes.getByRole("checkbox", { name: "Select all" }).click()
  await classes.getByRole("button", { name: "Add", exact: true }).click()
  await expect(
    page.getByText("No subjects to add for Class 10: set their curriculum")
  ).toBeVisible()
  const subjects = page.getByRole("list", { name: "Subjects of Class 9" })
  await expect(subjects).toContainText("CQ 70 (pass 23) · MCQ 30 (pass 10)")
  await expect(subjects.getByRole("listitem")).toHaveCount(2)
  await expectAccessible(page)

  // The other exam screens keep their own page beside /app/exams/<id>.
  await page.goto(school.url("/app/exams/marks"))
  await expect(page.getByRole("heading", { name: "Mark entry" })).toBeVisible()
})

test("a subject's marks change for one exam; subjects leave and rejoin", async ({
  page,
}) => {
  await schoolWithExam(page, "exam-subjects")
  const subjects = page.getByRole("list", { name: "Subjects of Class 9" })

  // Physics is out of 50 in this exam only.
  await page.getByRole("button", { name: "Actions for Physics" }).click()
  await page.getByRole("menuitem", { name: "Edit marks" }).click()
  const marks = page.getByRole("dialog", { name: "Physics in Class 9" })
  await marks.getByLabel("Full", { exact: true }).nth(0).fill("35")
  await marks.getByLabel("Pass", { exact: true }).nth(0).fill("12")
  await marks.getByLabel("Full", { exact: true }).nth(1).fill("15")
  await marks.getByLabel("Pass", { exact: true }).nth(1).fill("5")
  await marks.getByRole("button", { name: "Save changes" }).click()
  await expect(subjects).toContainText("CQ 35 (pass 12) · MCQ 15 (pass 5)")

  // Bangla leaves the exam and comes back.
  await page.getByRole("button", { name: "Actions for Bangla" }).click()
  await page.getByRole("menuitem", { name: "Remove from exam" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove from exam" })
    .click()
  await expect(subjects.getByRole("listitem")).toHaveCount(1)
  await page.getByRole("button", { name: "Add subjects" }).click()
  const missing = page.getByRole("dialog", { name: "Add subjects to Class 9" })
  await missing.getByRole("checkbox", { name: "Bangla" }).click()
  await missing.getByRole("button", { name: "Add", exact: true }).click()
  await expect(subjects.getByRole("listitem")).toHaveCount(2)
})

test("an exam opens for marks, and marks freeze its setup", async ({
  page,
}) => {
  const { school, examId } = await schoolWithExam(page, "exam-open")
  const subjects = page.getByRole("list", { name: "Subjects of Class 9" })

  // Open: a mark sheet per subject for section A.
  await page.getByRole("button", { name: "Open for marks" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Open for marks" })
    .click()
  await expect(page.getByText("Exam open for marks")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Add missing mark sheets" })
  ).toBeVisible()
  const sheets = await bff<{ id: string; subjectName: string }[]>(
    page,
    `/exams/${examId}/mark-sheets`
  )
  expect(sheets).toHaveLength(2)

  // Once Physics has a mark, its setup is fixed and the exam stays.
  await bff(page, "/grading-systems/templates/bd-gpa-5", {
    method: "POST",
    body: {},
  })
  const physics = sheets.find((s) => s.subjectName === "Physics")!
  const grid = await bff<{
    subject: { components: { id: string }[] }
    students: { enrollmentId: string }[]
  }>(page, `/mark-sheets/${physics.id}/marks`)
  await bff(page, `/mark-sheets/${physics.id}/marks`, {
    method: "PUT",
    headers: { "idempotency-key": crypto.randomUUID() },
    body: {
      entries: [
        {
          enrollmentId: grid.students[0].enrollmentId,
          componentId: grid.subject.components[0].id,
          value: 30,
        },
      ],
    },
  })
  await page.reload()
  await settle(page)
  await expect(subjects.getByText("Marks entered")).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Actions for Physics" })
  ).toHaveCount(0)
  await expectAccessible(page)

  await page.goto(school.url("/app/exams"))
  await settle(page)
  await page
    .getByRole("button", { name: "Actions for Half-yearly exam" })
    .click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(confirm).toContainText("Marks have been entered for this exam")
  await expectAccessible(page)
})
