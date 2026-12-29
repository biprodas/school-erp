import {
  bff,
  createSchool,
  firstSignIn,
  openSchool,
  ownerPage,
  roleId,
  settle,
  uniquePhone,
} from "./support/school"
import { openExam } from "./support/exams"
import { expect, expectAccessible, test } from "./support/test"

// F5 (doc/frontend-feature-plan.md 8): the mark entry grid.

test("a subject teacher enters marks by keyboard only", async ({
  page,
  browser,
}) => {
  // Two people sign in, and the class is set up through the API.
  test.setTimeout(180_000)
  const school = await createSchool("marks")
  await ownerPage(page, school)
  await openSchool(page, school)
  const { seeded, classSubjects } = await openExam(page)
  const post = <T = { id: string }>(path: string, body: object) =>
    bff<T>(page, path, { method: "POST", body })

  // Rina teaches Physics only.
  const phone = uniquePhone()
  const { id: employeeId } = await post("/employees", {
    firstName: "Rina",
    lastName: "Teacher",
    phone,
  })
  const invite = await post<{ temporaryPassword: string }>(
    `/employees/${employeeId}/invite`,
    { roleIds: [await roleId(page, "teacher")] }
  )
  await post("/subject-teachers", {
    sectionId: seeded.sections["Class 9"],
    classSubjectId: classSubjects.Physics,
    employeeId,
  })
  const context = await browser.newContext()
  const teacher = await context.newPage()
  await firstSignIn(teacher, school.origin, phone, invite.temporaryPassword)
  await teacher.goto(school.url("/app/exams/marks"))
  await settle(teacher)
  await expect(teacher.getByRole("link", { name: /Physics/ })).toBeVisible()
  await expect(teacher.getByRole("link", { name: /Bangla/ })).toHaveCount(0)
  await expectAccessible(teacher)

  await teacher.getByRole("link", { name: /Physics/ }).focus()
  await teacher.keyboard.press("Enter")
  const cell = (name: string, part: string) =>
    teacher.getByRole("textbox", { name: `${name}, ${part}`, exact: true })
  await cell("Nusrat Jahan", "CQ").focus()
  await teacher.keyboard.type("60")
  await teacher.keyboard.press("Enter")
  await teacher.keyboard.type("50")
  await teacher.keyboard.press("Tab")
  await expect(cell("Rafi Islam", "MCQ")).toBeFocused()
  await teacher.keyboard.type("31")
  await expect(teacher.getByText("At most 30")).toBeVisible()
  await expectAccessible(teacher)
  await cell("Rafi Islam", "MCQ").focus()
  await teacher.keyboard.press("ControlOrMeta+a")
  await teacher.keyboard.type("8")
  await teacher.keyboard.press("ArrowUp")
  await expect(cell("Nusrat Jahan", "MCQ")).toBeFocused()
  await teacher.keyboard.type("25")
  await expect(teacher.getByText("All marks saved")).toBeVisible()

  // Moving on after a save still leaves the cell: its mark stays selected.
  await cell("Rafi Islam", "MCQ").focus()
  await teacher.keyboard.press("ArrowLeft")
  await expect(cell("Rafi Islam", "CQ")).toBeFocused()

  // 85 is an A+; 58 fails on the MCQ's own pass mark.
  const row = (name: RegExp) => teacher.getByRole("row", { name })
  await expect(row(/Nusrat Jahan/)).toContainText("A+")
  await expect(row(/Rafi Islam/)).toContainText("58")
  await expect(row(/Rafi Islam/)).toContainText("F")
  await expect(teacher.getByText("2 of 2 students complete")).toBeVisible()
  await expectAccessible(teacher)

  // Offline: kept, and saved once the connection is back.
  await context.setOffline(true)
  await cell("Rafi Islam", "MCQ").fill("ab")
  await expect(teacher.getByText(/Not saved. Trying again/)).toBeVisible()
  await context.setOffline(false)
  await expect(teacher.getByText("All marks saved")).toBeVisible()
  await teacher.reload()
  await settle(teacher)
  await expect(cell("Rafi Islam", "MCQ")).toHaveValue("AB")
  await expect(cell("Nusrat Jahan", "CQ")).toHaveValue("60")
  await context.close()
})
