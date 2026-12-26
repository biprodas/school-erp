import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): designations with a default role,
// the staff directory, a profile with a photo, inviting a phone-only
// teacher with a sign-in slip, and a teacher kept while they teach.

/** A 1×1 PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

test("staff are added, invited to sign in and kept while they teach", async ({
  page,
}) => {
  const school = await createSchool("staff")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, []]])
  // Accounts are global: a fresh number, so the invite makes a new one.
  const phone = `017${String(Date.now()).slice(-8)}`

  // A designation whose invites give the Teacher role.
  await page.goto(school.url("/dashboard/staff/designations"))
  await settle(page)
  await page.getByRole("button", { name: "Add designation" }).first().click()
  const designation = page.getByRole("dialog", { name: "Add a designation" })
  await designation.getByLabel("Title").fill("Assistant Teacher")
  await designation
    .getByLabel("Default role")
    .selectOption({ label: "teacher" })
  await designation.getByRole("button", { name: "Add designation" }).click()
  await expect(designation).toBeHidden()
  // A table on desktop, cards on a phone: check the page's main area.
  await expect(page.getByRole("main")).toContainText("teacher")

  // Add a phone-only teacher; the profile opens.
  await page.goto(school.url("/dashboard/staff"))
  await settle(page)
  await page.getByRole("button", { name: "Add staff" }).first().click()
  const add = page.getByRole("dialog", { name: "Add a staff member" })
  await add.getByLabel("First name").fill("Karim")
  await add.getByLabel("Last name").fill("Mia")
  await add
    .getByLabel("Designation")
    .selectOption({ label: "Assistant Teacher" })
  await add.getByLabel("Phone (optional)").fill(phone)
  await add.getByRole("button", { name: "Add staff" }).click()
  await expect(page.getByRole("heading", { name: "Karim Mia" })).toBeVisible()
  await expect(page.getByText("Not invited yet.")).toBeVisible()
  await expectAccessible(page)

  // A photo.
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "karim.png", mimeType: "image/png", buffer: PNG })
  await expect(page.getByText("Photo saved")).toBeVisible()

  // Invite: the designation's role, and a slip password shown once.
  await page.getByRole("button", { name: "Invite to sign in" }).click()
  const invite = page.getByRole("dialog", {
    name: "Invite Karim Mia to sign in",
  })
  await expect(invite.getByLabel("Role")).toHaveValue(/.+/)
  await invite.getByRole("button", { name: "Invite" }).click()
  const done = page.getByRole("dialog", { name: "Invited" })
  await expect(done.getByLabel("One-time password")).not.toBeEmpty()
  await done.getByRole("button", { name: "Done" }).click()
  await expect(page.getByText(/Can sign in as/)).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Invite to sign in" })
  ).toBeHidden()

  // The directory finds them and shows they can sign in.
  await page.goto(school.url("/dashboard/staff"))
  await settle(page)
  await page.getByRole("searchbox", { name: "Search staff" }).fill("Karim")
  const main = page.getByRole("main")
  await expect(main).toContainText("Karim Mia")
  await expect(main).toContainText("Can sign in")

  // While they teach a section, they stay.
  const [karim] = await bff<{ id: string }[]>(page, "/employees?q=Karim")
  await bff(page, "/class-teachers", {
    method: "POST",
    body: { sectionId: seeded.sections["Class 6"], employeeId: karim.id },
  })
  await page.goto(school.url(`/dashboard/staff/${karim.id}`))
  await settle(page)
  await page.getByRole("button", { name: "Delete" }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toContainText("still sign in")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(
    confirm.getByText(/current class or subject teacher/)
  ).toBeVisible()
})

test("a mistyped staff link says so", async ({ page }) => {
  const school = await createSchool("staff-404")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/dashboard/staff/not-an-id"))
  await expect(page.getByText("Staff member not found")).toBeVisible()
})
