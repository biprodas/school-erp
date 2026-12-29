import { approveMarks, openExam } from "./support/exams"
import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F5 (doc/frontend-feature-plan.md 8): report cards for a section and a student.

test("report cards are made for a section and downloaded for one student", async ({
  page,
}) => {
  test.setTimeout(180_000)
  const school = await createSchool("cards")
  await ownerPage(page, school)
  await openSchool(page, school)
  const { examId } = await openExam(page)
  await page.goto(school.url("/app/exams/report-cards"))
  await settle(page)
  await expect(
    page.getByText("No results in this session have been worked out yet.")
  ).toBeVisible()
  await expectAccessible(page)
  await approveMarks(page, examId, (_, part) =>
    part === "written" ? 80 : part === "cq" ? 56 : 24
  )

  // From the result to its cards.
  await page.getByRole("link", { name: "Go to results" }).click()
  await page.getByRole("link", { name: /Half-yearly exam/ }).click()
  const sheet = page.getByRole("table", { name: "Tabulation sheet" })
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  await page
    .getByRole("main")
    .getByRole("link", { name: "Report cards" })
    .click()
  await expect(
    page.getByText("These results aren't published yet")
  ).toBeVisible()
  const sections = page.getByRole("list", { name: "Sections" })
  await expect(sections).toContainText("2 students · No cards yet")
  await expect(sections).toContainText("2 students have no remarks yet.")
  await page.getByLabel("Language of the cards").selectOption("Bangla")
  await expectAccessible(page)
  await sections.getByRole("button", { name: /^Make cards/ }).click()
  const file = sections.getByRole("button", { name: "Download", exact: true })
  await expect(file).toBeVisible({ timeout: 60_000 })
  await expect(sections).toContainText("All cards made")
  await expectAccessible(page)
  const all = page.waitForEvent("download")
  await file.click()
  const cards = await all
  expect(cards.suggestedFilename()).toMatch(/^report-cards-.*\.pdf$/)
  if (process.env.E2E_KEEP_PDF) await cards.saveAs(process.env.E2E_KEEP_PDF)

  // One student's own card, outdated once the remarks change.
  await page.goBack()
  await sheet.getByRole("button").first().click()
  const student = page.getByRole("dialog")
  await expect(student.getByText(/^Made \d/)).toBeVisible()
  await student.getByLabel("Class teacher's remarks").fill("Steady progress")
  await student.getByRole("button", { name: "Save", exact: true }).click()
  await expect(
    student.getByText("The remarks changed after this card was made.")
  ).toBeVisible()
  await expectAccessible(page)
  const one = page.waitForEvent("download")
  await student.getByRole("button", { name: "Download report card" }).click()
  expect((await one).suggestedFilename()).toMatch(/^report-card-.*\.pdf$/)
  await student.getByRole("link", { name: "Make report cards" }).click()
  await expect(sections).toContainText("Remarks changed on 1 card since.")

  // Reopened marks: no cards until the results are worked out again.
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
    page.getByText("once the results are worked out again")
  ).toBeVisible()
  await expect(
    sections.getByRole("button", { name: /^Make again/ })
  ).toBeDisabled()
})
