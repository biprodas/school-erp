import { today } from "./support/env"
import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F3 (doc/frontend-feature-plan.md 6): taking a section's attendance, and
// a change to a saved status that needs a reason.

/** Today, or Thursday when today is the default weekend day (Friday). */
function schoolDay(): string {
  const day = today()
  const date = new Date(`${day}T00:00:00Z`)
  if (date.getUTCDay() !== 5) return day
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

test("a section's attendance is taken, then corrected with a reason", async ({
  page,
}) => {
  const school = await createSchool("attendance")
  await ownerPage(page, school)
  await openSchool(page, school)
  await seedSchool(page, [
    [
      "Class 6",
      6,
      [
        ["Rafi", "Ahmed"],
        ["Nusrat", "Jahan"],
        ["Tanvir", "Hasan"],
      ],
    ],
  ])
  const day = schoolDay()
  const query = day === today() ? "" : `?date=${day}`

  await page.goto(school.url(`/app/attendance/take${query}`))
  await settle(page)
  await expect(page.getByText("0 of 1 sections taken")).toBeVisible()
  await page.getByRole("button", { name: /Class 6 – A/ }).click()
  await expect(
    page.getByRole("heading", { name: "Class 6 – A", level: 2 })
  ).toBeVisible()
  await expect(
    page.getByText("Everyone is Present until you save.")
  ).toBeVisible()

  // One tap marks Nusrat absent; everyone else stays Present.
  await page
    .getByRole("radiogroup", { name: "Status of Nusrat Jahan" })
    .getByRole("radio", { name: "Absent" })
    .click()
  const counts = page.getByRole("status", { name: "Count so far" })
  await expect(counts).toContainText("Present 2")
  await expect(counts).toContainText("Absent 1")
  await expectAccessible(page)
  await page.getByRole("button", { name: "Save attendance" }).click()
  await expect(page.getByText("Attendance saved for 3 students")).toBeVisible()
  await expect(page.getByText(/· Saved /)).toBeVisible()

  // Changing a saved status asks why, and the change is listed.
  await page
    .getByRole("radiogroup", { name: "Status of Nusrat Jahan" })
    .getByRole("radio", { name: "Late" })
    .click()
  await page.getByRole("button", { name: "Save changes" }).click()
  const dialog = page.getByRole("alertdialog")
  await dialog.getByLabel("Reason").fill("Came after the roll call")
  await dialog.getByRole("button", { name: "Save changes" }).click()
  const changes = page.getByRole("region", { name: "Changes to this register" })
  await expect(changes).toContainText("Nusrat Jahan: Absent → Late")
  await expect(changes).toContainText("Came after the roll call")

  // The board shows the section as taken.
  await page.getByRole("button", { name: "All sections" }).click()
  await expect(page.getByText("1 of 1 sections taken")).toBeVisible()
})

test("approved leave shows in a taken register, and holidays close days", async ({
  page,
}) => {
  const school = await createSchool("leave")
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
  ])
  const sectionId = seeded.sections["Class 6"]
  const day = schoolDay()
  // The register is taken first: everyone Present.
  await bff(page, `/attendance/sections/${sectionId}?date=${day}`, {
    method: "PUT",
    body: { records: [] },
  })

  // Nusrat's guardian phoned in: the request is entered, then approved.
  await page.goto(school.url("/app/attendance/leaves"))
  await settle(page)
  await page.getByRole("button", { name: "New request" }).first().click()
  const sheet = page.getByRole("dialog", { name: "New request" })
  await sheet.getByRole("combobox", { name: "Student" }).fill("Nusrat")
  await page.getByRole("option", { name: /Nusrat Jahan/ }).click()
  await expect(sheet.getByText("Class 6 – A")).toBeVisible()
  await sheet.getByLabel("First day").fill(day)
  await sheet.getByLabel("Reason").fill("Fever")
  await sheet.getByRole("button", { name: "Add request" }).click()
  await expect(page.getByText("Leave request added")).toBeVisible()
  await expectAccessible(page)

  await page
    .getByRole("button", { name: "Approve leave for Nusrat Jahan" })
    .first()
    .click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Approve" })
    .click()
  await expect(
    page.getByText("1 taken register now shows Leave.")
  ).toBeVisible()

  // The register now has her on Leave, with the change listed.
  const query = day === today() ? "" : `&date=${day}`
  await page.goto(
    school.url(`/app/attendance/take?section=${sectionId}${query}`)
  )
  await settle(page)
  await expect(
    page
      .getByRole("radiogroup", { name: "Status of Nusrat Jahan" })
      .getByRole("radio", { name: "Leave" })
  ).toHaveAttribute("aria-checked", "true")
  await expect(
    page.getByRole("region", { name: "Changes to this register" })
  ).toContainText("Present → Leave")

  // Holidays: the Bangladesh template, and one of the school's own.
  const year = day.slice(0, 4)
  await page.goto(school.url(`/app/attendance/holidays?year=${year}`))
  await settle(page)
  await page.getByRole("button", { name: "Add Bangladesh holidays" }).click()
  const result = page.getByRole("dialog", { name: "Bangladesh holidays" })
  await expect(result).toContainText("holidays added")
  await result.getByRole("button", { name: "Done" }).click()
  await expect(
    page.getByRole("region", { name: `December ${year}` })
  ).toContainText("Victory Day")

  await page.getByRole("button", { name: "Add holiday" }).click()
  const add = page.getByRole("dialog", { name: "Add holiday" })
  await add.getByLabel("Name", { exact: true }).fill("Sports day")
  await add.getByLabel("First day").fill(`${year}-11-12`)
  await add.getByRole("button", { name: "Add holiday" }).click()
  await expect(
    page.getByRole("region", { name: `November ${year}` })
  ).toContainText("Sports day")
  // Checked once the "Holiday added" toast has gone (a leaving toast is
  // hidden from screen readers while its close button still takes focus).
  await expect(page.getByText("Holiday added")).toBeHidden({ timeout: 10_000 })
  await expectAccessible(page)

  // No attendance on a holiday.
  await page.goto(
    school.url(`/app/attendance/take?section=${sectionId}&date=${year}-12-16`)
  )
  await settle(page)
  await expect(
    page.getByText("Holiday: Victory Day. No attendance is taken.")
  ).toBeVisible()
})

test("the registers show the day, the month and its PDF", async ({ page }) => {
  const school = await createSchool("registers")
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
  ])
  const sectionId = seeded.sections["Class 6"]
  const day = schoolDay()
  await bff(page, `/attendance/sections/${sectionId}?date=${day}`, {
    method: "PUT",
    body: { records: [] },
  })

  // The day: the section is taken, everyone attended.
  await page.goto(school.url(`/app/attendance/registers?date=${day}`))
  await settle(page)
  const row = page.getByRole("row", { name: /Class 6 – A/ })
  await expect(row).toContainText("Taken")
  await expect(row).toContainText("100%")
  await expectAccessible(page)

  // The month: a row per student, then the paper register as a PDF.
  await page.goto(
    school.url(
      `/app/attendance/registers?tab=monthly&section=${sectionId}&month=${day.slice(0, 7)}`
    )
  )
  await settle(page)
  const grid = page.getByRole("table", { name: /^Register of Class 6 – A/ })
  await expect(grid.getByRole("row", { name: /Nusrat Jahan/ })).toContainText(
    "100%"
  )
  await expectAccessible(page)
  await page.getByRole("button", { name: "Make PDF" }).click()
  await expect(
    page.getByRole("button", { name: "Download", exact: true })
  ).toBeVisible({
    timeout: 60_000,
  })

  // Nobody is below 75%.
  await page.getByRole("tab", { name: "Low attendance" }).click()
  await expect(page.getByText(/^No students below the threshold/)).toBeVisible()
})
