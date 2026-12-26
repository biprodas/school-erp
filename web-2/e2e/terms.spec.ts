import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): a session's page with its terms,
// which divide the session without overlapping.

test("a session's terms are added, kept apart and edited", async ({ page }) => {
  const school = await createSchool("terms")
  await ownerPage(page, school)
  await openSchool(page, school)
  const { yearId } = await seedSchool(page, [["Class 6", 6, []]])
  const session = await bff<{ name: string; startDate: string }>(
    page,
    `/academic-years/${yearId}`
  )
  const year = session.startDate.slice(0, 4)

  // From the sessions list to the session's page.
  await page.goto(school.url("/dashboard/academics/sessions"))
  await settle(page)
  await page.getByRole("link", { name: session.name }).first().click()
  await expect(
    page.getByRole("heading", { level: 1, name: new RegExp(session.name) })
  ).toBeVisible()
  // Links into the session's other screens (the sidebar has its own).
  await expect(
    page
      .getByRole("navigation", { name: "In this session" })
      .getByRole("link", { name: "Curriculum" })
  ).toHaveAttribute("href", `/dashboard/academics/curriculum?session=${yearId}`)
  await expect(page.getByText("No terms.", { exact: false })).toBeVisible()

  const addTerm = async (name: string, start: string, end: string) => {
    await page.getByRole("button", { name: "Add term" }).click()
    const sheet = page.getByRole("dialog", {
      name: `Add a term to ${session.name}`,
    })
    await sheet.getByLabel("Name").fill(name)
    await sheet.getByLabel("Starts").fill(start)
    await sheet.getByLabel("Ends").fill(end)
    await sheet.getByRole("button", { name: "Add term" }).click()
    return sheet
  }

  await expect(
    await addTerm("Half-yearly", `${year}-01-01`, `${year}-06-30`)
  ).toBeHidden()
  await expect(
    await addTerm("Annual", `${year}-07-01`, `${year}-12-31`)
  ).toBeHidden()
  const terms = page.getByRole("list", { name: "Terms" })
  await expect(terms.locator(":scope > li")).toHaveCount(2)
  await expectAccessible(page)

  // A term can't share days with another.
  const overlapping = await addTerm(
    "Mid-year",
    `${year}-06-01`,
    `${year}-07-31`
  )
  await expect(
    overlapping.getByText("These dates overlap another term of the session.")
  ).toBeVisible()
  await overlapping.getByRole("button", { name: "Cancel" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard" })
    .click()

  // Rename one, then delete it.
  await page.getByRole("button", { name: "Actions for Annual" }).click()
  await page.getByRole("menuitem", { name: "Edit" }).click()
  const edit = page.getByRole("dialog", { name: "Edit Annual" })
  await edit.getByLabel("Name").fill("Final")
  await edit.getByRole("button", { name: "Save changes" }).click()
  await expect(edit).toBeHidden()
  await expect(terms).toContainText("Final")

  await page.getByRole("button", { name: "Actions for Final" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(terms.locator(":scope > li")).toHaveCount(1)
})
