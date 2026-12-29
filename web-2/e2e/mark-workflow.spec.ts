import { openExam } from "./support/exams"
import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F5 (doc/frontend-feature-plan.md 8): submit, verify, approve, reopen.

test("mark sheets go from submitted to approved, and one comes back", async ({
  page,
}) => {
  test.setTimeout(180_000)
  const school = await createSchool("workflow")
  await ownerPage(page, school)
  await openSchool(page, school)
  const { examId } = await openExam(page)
  await bff(page, "/settings/results", {
    method: "PATCH",
    body: { verifyStep: true },
  })
  const sheets = await bff<{ id: string; subjectName: string }[]>(
    page,
    `/exams/${examId}/mark-sheets`
  )
  const idOf = (name: string) => sheets.find((s) => s.subjectName === name)!.id
  const fill = async (name: string, skipLast: boolean) => {
    const path = `/mark-sheets/${idOf(name)}/marks`
    const grid = await bff<{
      students: { enrollmentId: string }[]
      subject: { components: { id: string }[] }
    }>(page, path)
    const cells = grid.students.flatMap((s) =>
      grid.subject.components.map((c) => ({
        enrollmentId: s.enrollmentId,
        componentId: c.id,
        value: 28,
      }))
    )
    await bff(page, path, {
      method: "PUT",
      body: { entries: skipLast ? cells.slice(0, -1) : cells },
    })
  }
  await fill("Bangla", false)
  await fill("Physics", true)
  await bff(page, `/mark-sheets/${idOf("Bangla")}/submit`, {
    method: "POST",
    body: {},
  })
  await bff(page, `/mark-sheets/${idOf("Bangla")}/verify`, {
    method: "POST",
    body: {},
  })

  // From the exam to its board, and into Physics.
  await page.goto(school.url(`/app/exams/${examId}`))
  await settle(page)
  await expect(page.getByText("0 of 2 mark sheets approved")).toBeVisible()
  await expect(page.getByText("In progress 1 · Verified 1")).toBeVisible()
  await expectAccessible(page)
  await page.getByRole("link", { name: "See mark sheets" }).click()
  await expect(
    page.getByRole("checkbox", { name: "Select Bangla, Class 9 – A" })
  ).toBeVisible()
  await expectAccessible(page)
  await page.getByRole("link", { name: /Physics/ }).click()

  // One mark is missing.
  await page.getByRole("button", { name: "Submit marks" }).click()
  await expect(
    page.getByText("1 student still needs marks, absent or exempt.")
  ).toBeVisible()
  const missing = page.getByRole("textbox", { name: "Rafi Islam, MCQ" })
  await expect(missing).toBeFocused()
  await missing.fill("20")
  await expect(page.getByText("2 of 2 students complete")).toBeVisible()
  const dialog = page.getByRole("alertdialog")
  const step = async (name: string) => {
    await page.getByRole("button", { name, exact: true }).click()
    await dialog.getByRole("button", { name, exact: true }).click()
    await expect(dialog).toBeHidden()
  }
  await step("Submit marks")
  await expect(page.getByText(/have been submitted/)).toBeVisible()
  await expect(page.getByRole("textbox")).toHaveCount(0)
  await step("Verify")
  await expect(page.getByText(/Verified \d/)).toBeVisible()
  await expectAccessible(page)

  // Both are ready: approved together.
  await page.getByRole("link", { name: "All mark sheets" }).click()
  await page.getByRole("checkbox", { name: /Select all 2 sheets/ }).click()
  await page.getByRole("button", { name: "Approve 2 sheets" }).click()
  await expectAccessible(page)
  await dialog.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByText("2 of 2 mark sheets approved")).toBeVisible()

  // Physics goes back to its teacher with the reason.
  await page.getByRole("link", { name: /Physics/ }).click()
  await page.getByRole("button", { name: "Reopen" }).click()
  await dialog.getByLabel("Why is it reopened?").fill("MCQ marked again")
  await dialog.getByRole("button", { name: "Reopen" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Reopened: MCQ marked again")).toBeVisible()
  await expect(missing).toHaveValue("20")
  await page.getByRole("link", { name: "All mark sheets" }).click()
  await expect(page.getByText("1 of 2 mark sheets approved")).toBeVisible()
  await expect(page.getByRole("link", { name: /Physics/ })).toContainText(
    "MCQ marked again"
  )
})
