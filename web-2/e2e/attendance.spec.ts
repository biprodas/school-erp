import { today } from "./support/env"
import {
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
