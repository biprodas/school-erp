import {
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
  uniquePhone,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F2 (doc/frontend-feature-plan.md 5): a student's profile. Link a new
// guardian, print their sign-in slip, change the student's status, and
// reach the child again from the guardian's page.

test("a profile links a guardian, prints their slip and changes status", async ({
  page,
}) => {
  const school = await createSchool("profile")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Rafi", "Ahmed"]]]])
  const studentId = seeded.students["Rafi Ahmed"].studentId

  await page.goto(school.url(`/app/students/${studentId}?tab=guardians`))
  await settle(page)
  await expect(
    page.getByRole("heading", { name: "Rafi Ahmed", level: 1 })
  ).toBeVisible()
  await expect(page.getByText("No guardians linked.")).toBeVisible()

  // A new guardian, with a phone for their portal sign-in.
  await page.getByRole("button", { name: "Link guardian" }).click()
  await page.getByRole("radio", { name: "New guardian" }).click()
  await page.getByLabel("Phone (optional)").fill(uniquePhone())
  await page.getByLabel("Name", { exact: true }).fill("Karim Ahmed")
  await page.getByRole("button", { name: "Link", exact: true }).click()
  await expect(page.getByText("Karim Ahmed linked")).toBeVisible()
  const card = page.getByRole("listitem").filter({ hasText: "Karim Ahmed" })
  await expect(card).toContainText("Main contact")
  await expect(card).toContainText("Has a portal sign-in")
  await expectAccessible(page)

  // Their printed slip: a one-time password, shown once.
  await card.getByRole("button", { name: "Sign-in slip" }).click()
  await page.getByRole("button", { name: "Make slip" }).click()
  const slip = page.getByRole("dialog", { name: "Portal sign-in slip" })
  await expect(slip).toContainText("One-time password")
  await expect(slip.locator(".font-mono")).toHaveText(/^\S{10}$/)
  await slip.getByRole("button", { name: "Done" }).click()

  // Suspended, with a reason; the change is in the history.
  await page.getByRole("button", { name: "Change status" }).click()
  await page.getByLabel("New status").selectOption("suspended")
  await page.getByLabel("Reason").fill("Repeated absence")
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Change status" })
    .click()
  await expect(page.getByText("Status changed to Suspended")).toBeVisible()
  await page.getByRole("tab", { name: "History" }).click()
  await expect(page.getByRole("tabpanel", { name: "History" })).toContainText(
    "Repeated absence"
  )

  // The guardian's page leads back to the child.
  await page.goto(school.url("/app/guardians"))
  await settle(page)
  await page.getByRole("link", { name: "Karim Ahmed" }).first().click()
  await expect(
    page.getByRole("heading", { name: "Karim Ahmed", level: 1 })
  ).toBeVisible()
  await expect(page.getByRole("main")).toContainText("Class 6 – A")
  await expectAccessible(page)
  await page.getByRole("link", { name: "Rafi Ahmed" }).click()
  await expect(page).toHaveURL(new RegExp(`/app/students/${studentId}`))
})
