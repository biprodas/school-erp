import { approveMarks, openExam } from "./support/exams"
import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F5 (doc/frontend-feature-plan.md 8): results, from approved marks to published.

test("results are checked, remarked and published, then combined", async ({
  page,
}) => {
  test.setTimeout(180_000)
  const school = await createSchool("results")
  await ownerPage(page, school)
  await openSchool(page, school)
  const { seeded, examId } = await openExam(page)
  // The first student does well; the second fails Physics.
  const marks = (student: number, part: string) =>
    student === 0
      ? { written: 85, cq: 60, mcq: 28 }[part]!
      : { written: 62, cq: 15, mcq: 12 }[part]!
  await approveMarks(page, examId, marks)

  // The last approval works the results out by itself.
  await page.goto(school.url("/app/exams/results"))
  await settle(page)
  await expectAccessible(page)
  await page.getByRole("link", { name: /Half-yearly exam/ }).click()
  const sheet = page.getByRole("table", { name: "Tabulation sheet" })
  await expect(sheet.getByRole("row", { name: /5\.00 A\+ Pass/ })).toBeVisible({
    timeout: 20_000,
  })
  await expect(sheet.getByRole("row", { name: /F Fail/ })).toBeVisible()
  await expect(page.getByText("Ready to publish")).toBeVisible()
  await expectAccessible(page)

  await page.getByRole("tab", { name: "Failed list" }).click()
  await expect(page.getByRole("table", { name: "Failed list" })).toContainText(
    "Physics"
  )
  await page.getByRole("tab", { name: "Subject analysis" }).click()
  await expect(
    page.getByRole("row", { name: /^Physics 2 0 1 1 50%/ })
  ).toBeVisible()
  await expectAccessible(page)

  // The sheet on screen as a file.
  await page.getByRole("button", { name: "Export Subject analysis" }).click()
  await page.getByRole("menuitem", { name: "Excel" }).click()
  const download = page.waitForEvent("download")
  await page
    .getByRole("button", { name: "Download", exact: true })
    .click({ timeout: 20_000 })
  expect((await download).suggestedFilename()).toMatch(/\.xlsx$/)

  // Remarks for both, one after the other.
  await page.getByRole("tab", { name: "Merit list" }).click()
  await page
    .getByRole("table", { name: "Merit list" })
    .getByRole("button")
    .first()
    .click()
  const remarks = page.getByLabel("Class teacher's remarks")
  await remarks.fill("Excellent work")
  await expect(
    page.getByRole("button", { name: "Save and next" })
  ).toBeInViewport({ ratio: 1 })
  await expectAccessible(page)
  await page.getByRole("button", { name: "Save and next" }).click()
  await expect(remarks).toHaveValue("")
  await remarks.fill("Needs practice in Physics")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(
    page.getByRole("button", { name: "Save", exact: true })
  ).toBeDisabled()
  // Focus stays in the sheet after saving, so Escape closes it.
  await expect(async () => {
    await page.keyboard.press("Escape")
    await expect(remarks).toBeHidden({ timeout: 1000 })
  }).toPass({ timeout: 10_000 })

  const dialog = page.getByRole("alertdialog")
  await page.getByRole("button", { name: "Publish" }).click()
  await expect(dialog).toContainText("2 students have results.")
  await expectAccessible(page)
  await dialog.getByRole("button", { name: "Publish" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(/· Published \d/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0)

  // The annual exam isn't open yet: the combined result waits for it.
  const { id: annual } = await bff<{ id: string }>(page, "/exams", {
    method: "POST",
    body: { academicYearId: seeded.yearId, name: "Annual exam", weight: 70 },
  })
  await bff(page, `/exams/${annual}/subjects`, {
    method: "POST",
    body: { classIds: [seeded.classes["Class 9"]] },
  })
  await page.getByRole("link", { name: "All results" }).click()
  await page.getByRole("button", { name: "Combine exams" }).click()
  const form = page.getByRole("dialog", { name: "Combine exams" })
  await form.getByRole("combobox", { name: "Class" }).click()
  await page.getByRole("option", { name: "Class 9" }).click()
  await form.getByLabel("Name").fill("Session result")
  await form.getByRole("checkbox", { name: "Half-yearly exam" }).click()
  await form.getByRole("checkbox", { name: "Annual exam" }).click()
  await form.getByLabel("Share of Half-yearly exam, percent").fill("30")
  await expect(form.getByText("Total 100%")).toBeVisible()
  await expectAccessible(page)
  await form.getByRole("button", { name: "Create" }).click()
  const combined = page.getByRole("link", { name: /Session result/ })
  await expect(combined).toContainText("Annual exam isn't open for marks yet")

  // Opened and approved, both exams count.
  await bff(page, `/exams/${annual}/open`, { method: "POST", body: {} })
  await approveMarks(page, annual, (_, part) =>
    part === "written" ? 80 : part === "cq" ? 56 : 24
  )
  await combined.click()
  await expect(sheet.getByRole("row", { name: /5\.00 A\+ Pass/ })).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.getByText("Annual exam 70%")).toBeVisible()
  await expectAccessible(page)

  // Reopening a published exam's marks says so on its result.
  const [first] = await bff<{ id: string }[]>(
    page,
    `/exams/${examId}/mark-sheets`
  )
  await bff(page, `/mark-sheets/${first.id}/reopen`, {
    method: "POST",
    body: { reason: "Marked again" },
  })
  await page.reload()
  await expect(
    page.getByText("the results below are out of date")
  ).toBeVisible()
  await page.goto(school.url("/app/exams/results"))
  const reopened = page.getByRole("link", { name: /^Half-yearly exam/ })
  await expect(reopened).toContainText("Marks reopened")
  await reopened.click()
  await expect(
    page.getByText("Families still see the results below")
  ).toBeVisible()
  await expectAccessible(page)
})
