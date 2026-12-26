import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"
import { today } from "./support/env"

// F1 (doc/frontend-feature-plan.md 4): sessions, with copying a session's
// structure into the next one as a background job.

test("a school adds next year's session, copies this year into it and moves on", async ({
  page,
}) => {
  const school = await createSchool("sessions")
  await ownerPage(page, school)
  await openSchool(page, school)
  await seedSchool(page, [["Class 6", 6, []]])
  const year = Number(today().slice(0, 4))
  const next = String(year + 1)

  await page.goto(school.url("/dashboard/academics/sessions"))
  await settle(page)
  const current = page.getByRole("button", { name: `Actions for ${year}` })
  await expect(current).toBeVisible()
  await expectAccessible(page)

  // A session that overlaps this one is refused; the fixed dates go in.
  await page.getByRole("button", { name: "Add session" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Add a session" })
  await sheet.getByLabel("Name").fill(next)
  await sheet.getByLabel("Starts").fill(`${year}-12-01`)
  await sheet.getByLabel("Ends").fill(`${next}-12-31`)
  await sheet.getByRole("button", { name: "Add session" }).click()
  await expect(
    sheet.getByText("These dates overlap another session.")
  ).toBeVisible()
  await sheet.getByLabel("Starts").fill(`${next}-01-01`)
  await sheet.getByRole("button", { name: "Add session" }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText("Session added")).toBeVisible()

  // Copy this year's sections into next year, as a job.
  await page.getByRole("button", { name: `Actions for ${next}` }).click()
  await page
    .getByRole("menuitem", { name: "Copy from another session" })
    .click()
  const copy = page.getByRole("dialog", { name: `Copy into ${next}` })
  await copy.getByRole("combobox", { name: "Copy from" }).click()
  await page.getByRole("option", { name: new RegExp(String(year)) }).click()
  await copy.getByRole("button", { name: "Start copying" }).click()
  await expect(copy).toBeHidden()
  await expect(page.getByText(`Copying into ${next}: done`)).toBeVisible({
    timeout: 30_000,
  })
  const sessions = await bff<{ id: string; name: string }[]>(
    page,
    "/academic-years"
  )
  const nextId = sessions.find((s) => s.name === next)!.id
  const sections = await bff<{ name: string }[]>(
    page,
    `/sections?academicYearId=${nextId}`
  )
  expect(sections.map((s) => s.name)).toEqual(["A"])

  // Make next year current; then this year can be deleted.
  await page.getByRole("button", { name: `Actions for ${next}` }).click()
  await page.getByRole("menuitem", { name: "Make current" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Make current" })
    .click()
  await expect(
    page.getByText(`${next} is now the current session`)
  ).toBeVisible()

  await current.click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(page.getByText("Session deleted")).toBeVisible()
  await expect(current).toBeHidden()
})
