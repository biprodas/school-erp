import { linkFromMail } from "./support/mail"
import {
  bff,
  createSchool,
  firstSignIn,
  inviteByPhone,
  MEMBER_PASSWORD,
  openSchool,
  ownerPage,
  roleId,
  settle,
  uniquePhone,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// Section 9: activation from an invite email, a forced password change,
// and what a teacher sees next to an admin.

test("an invited teacher activates from the email and lands on the dashboard", async ({
  page,
  browser,
}) => {
  const school = await createSchool("invite")
  await ownerPage(page, school)
  await openSchool(page, school)
  const email = `teacher-${school.slug}@example.test`
  await bff(page, "/users/invite", {
    method: "POST",
    body: {
      name: "Rina Teacher",
      email,
      roleIds: [await roleId(page, "teacher")],
    },
  })

  const link = await linkFromMail(
    email,
    // The template quotes attributes with ' (either quote is fine here).
    /href=["']([^"']*\/activate\?token=[^"']+)["']/
  )
  const context = await browser.newContext()
  const teacher = await context.newPage()
  await teacher.goto(link)
  await settle(teacher)
  await expect(
    teacher.getByRole("heading", { name: "Welcome, Rina Teacher" })
  ).toBeVisible()
  await expectAccessible(teacher)
  await teacher.locator("#password").fill(MEMBER_PASSWORD)
  await teacher.locator("#confirmPassword").fill(MEMBER_PASSWORD)
  await teacher.getByRole("button", { name: "Activate and sign in" }).click()
  await teacher.waitForURL("**/app")
  await expect(teacher.getByRole("heading", { level: 1 })).toBeVisible()

  // The link works once.
  const again = await context.newPage()
  await again.context().clearCookies()
  await again.goto(link)
  await expect(
    again.getByRole("heading", { name: "This invitation was already accepted" })
  ).toBeVisible()
  await context.close()
})

test("a member with a temporary password must change it first", async ({
  page,
  browser,
}) => {
  const school = await createSchool("forced")
  await ownerPage(page, school)
  await openSchool(page, school)
  const invite = await inviteByPhone(page, "Karim Accountant", "accountant")

  const context = await browser.newContext()
  const member = await context.newPage()
  await member.goto(school.url("/login"))
  await settle(member)
  await member.getByLabel("Email or phone").fill(invite.phone)
  await member
    .getByLabel("Password", { exact: true })
    .fill(invite.temporaryPassword)
  await member.getByRole("button", { name: "Sign in" }).click()
  await member.waitForURL("**/change-password**")
  await settle(member)
  await expectAccessible(member)

  // Nothing else opens until it is changed.
  await member.goto(school.url("/app"))
  await expect(member).toHaveURL(/\/change-password/)

  await member.locator("#currentPassword").fill(invite.temporaryPassword)
  await member.locator("#password").fill(MEMBER_PASSWORD)
  await member.locator("#confirmPassword").fill(MEMBER_PASSWORD)
  await member.getByRole("button", { name: "Change password" }).click()
  await member.waitForURL("**/app")
  await expect(member.getByRole("region", { name: "Finance" })).toBeVisible()
  await context.close()
})

test("a teacher sees only their menus and My day; the admin sees everything", async ({
  page,
  browser,
}, testInfo) => {
  const school = await createSchool("roles")
  await ownerPage(page, school)
  await openSchool(page, school)
  const invite = await inviteByPhone(page, "Rina Teacher", "teacher")

  const openMenu = async (p: import("@playwright/test").Page) => {
    if (testInfo.project.name === "mobile") {
      await p.getByRole("button", { name: "Show or hide the menu" }).click()
    }
    const nav = p.getByRole("navigation", { name: "Main menu" })
    await expect(nav.getByRole("link").first()).toBeVisible()
    return nav
  }

  // The admin: every category and the three dashboard groups.
  await page.reload()
  await settle(page)
  for (const group of ["My day", "School overview", "Finance"]) {
    await expect(page.getByRole("region", { name: group })).toBeVisible()
  }
  const adminNav = await openMenu(page)
  for (const category of ["Academics", "People", "Finance", "Administration"]) {
    await expect(adminNav.getByText(category, { exact: true })).toBeVisible()
  }

  const context = await browser.newContext({
    viewport: testInfo.project.use.viewport ?? undefined,
  })
  const teacher = await context.newPage()
  await firstSignIn(
    teacher,
    school.origin,
    invite.phone,
    invite.temporaryPassword
  )
  await expect(teacher).toHaveURL(/\/app$/)
  await expect(teacher.getByRole("region", { name: "My day" })).toBeVisible()
  await expect(
    teacher.getByRole("region", { name: "School overview" })
  ).toHaveCount(0)
  await expect(teacher.getByRole("region", { name: "Finance" })).toHaveCount(0)
  const teacherNav = await openMenu(teacher)
  await expect(
    teacherNav.getByText("Administration", { exact: true })
  ).toHaveCount(0)
  await expect(teacherNav.getByText("Finance", { exact: true })).toHaveCount(0)
  await expectAccessible(teacher)
  await context.close()
})

test("a school admin invites, changes roles, suspends and removes a user", async ({
  page,
  browser,
}) => {
  test.slow()
  const school = await createSchool("users")
  await ownerPage(page, school)
  await openSchool(page, school)
  await page.goto(school.url("/app/admin/users"))
  await settle(page)
  const main = page.getByRole("main")
  await expect(main).toContainText("Owner")
  await expectAccessible(page)

  // Invited by phone: a one-time password, shown once.
  const phone = uniquePhone()
  await page.getByRole("button", { name: "Invite someone" }).click()
  const sheet = page.getByRole("dialog", { name: "Invite someone" })
  await sheet.getByLabel("Full name").fill("Rina Akter")
  await sheet.getByLabel("Phone").fill(phone)
  await sheet
    .getByRole("checkbox", { name: "Teacher", exact: false })
    .first()
    .click()
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("invite.png") })
  await sheet.getByRole("button", { name: "Invite", exact: true }).click()
  const done = page.getByRole("dialog", { name: "Invited" })
  const first = await done.getByLabel("One-time password").innerText()
  await done.getByRole("button", { name: "Done" }).click()

  // The slip was lost: a new password replaces it.
  const actions = page.getByRole("button", { name: "Actions for Rina Akter" })
  await actions.click()
  await expectAccessible(page)
  await page.screenshot({
    path: test.info().outputPath("users.png"),
    fullPage: true,
  })
  await page.getByRole("menuitem", { name: "New one-time password" }).click()
  const second = await done.getByLabel("One-time password").innerText()
  expect(second).not.toBe(first)
  await done.getByRole("button", { name: "Done" }).click()

  // Roles are saved together.
  await actions.click()
  await page.getByRole("menuitem", { name: "Change roles" }).click()
  const roles = page.getByRole("dialog", { name: "Roles of Rina Akter" })
  await roles.getByRole("checkbox", { name: "Accountant" }).click()
  await roles.getByRole("button", { name: "Save roles" }).click()
  await expect(roles).toBeHidden()
  await expect(main).toContainText("Accountant")

  const context = await browser.newContext()
  const rina = await context.newPage()
  await firstSignIn(rina, school.origin, phone, second)
  await expect(rina.getByRole("region", { name: "Finance" })).toBeVisible()

  // Suspended: signed out at once.
  await actions.click()
  await page.getByRole("menuitem", { name: "Suspend" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Suspend" })
    .click()
  await expect(page.getByText("Rina Akter is suspended")).toBeVisible()
  await rina.goto(school.url("/app/account"))
  await expect(rina).toHaveURL(/\/login/)
  await context.close()

  await page.getByLabel("Status").selectOption("suspended")
  await expect(main).toContainText("Rina Akter")
  await actions.click()
  await page.getByRole("menuitem", { name: "Remove from school" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove from school" })
    .click()
  await expect(page.getByText("Nothing matches these filters")).toBeVisible()

  // The invitation and the removal are in the audit log.
  await page.goto(school.url("/app/admin/audit-log"))
  for (const action of [/User added/, /User removed/]) {
    await expect(
      main.getByRole("button", { name: action }).first()
    ).toBeVisible()
  }
})
