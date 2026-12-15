import { onHost, uniqueId } from "./support/env"
import { linkFromMail } from "./support/mail"
import { createSchool, ownerPage, settle } from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// Section 9: owner signup → onboarding → dashboard, all through the UI.

test("an owner signs up, verifies by email, sets the school up and lands on the dashboard", async ({
  page,
}) => {
  test.slow()
  const slug = uniqueId("signup").toLowerCase()
  const email = `owner-${slug}@example.test`

  await page.goto(onHost(null, "/signup"))
  await settle(page)
  await expectAccessible(page)
  await page.locator("#schoolName").fill(`Shapla ${slug}`)
  // The address follows the name; "Change" opens it to pick our own.
  await page.getByRole("button", { name: "Change" }).click()
  await page.locator("#slug").fill(slug)
  // The availability line under the open address field (the collapsed
  // summary above it, which holds the same address, is hidden now).
  await expect(
    page.getByText(new RegExp(`^${slug}\\.\\S+ is free$`))
  ).toBeVisible()
  await page.locator("#ownerName").fill("Owner Rahman")
  await page.locator("#email").fill(email)
  await page.locator("#password").fill("Owner-pass-123")
  await page.getByRole("button", { name: "Create school" }).click()

  await expect(page.getByText("Check your email")).toBeVisible()
  await expectAccessible(page)

  // The link points at the apex; open it on this run's apex host.
  const token = await linkFromMail(
    email,
    /signup\/verify\?token=([A-Za-z0-9_-]+)/
  )
  await page.goto(onHost(null, `/signup/verify?token=${token}`))
  await settle(page)
  await expectAccessible(page)
  await page.getByRole("button", { name: "Create my school" }).click()
  await page.waitForURL(`**${slug}.*/onboarding`)
  await settle(page)
  await expectAccessible(page)

  // Required steps, one page each; the steps list marks each one Done.
  const step = (name: string) =>
    page.getByRole("navigation", { name: "Setup steps" }).getByRole("button", {
      name: new RegExp(`^${name}`),
    })
  await page.getByLabel("District").fill("Dhaka")
  await page.getByLabel("Phone").fill("01712345678")
  await page.getByRole("button", { name: "Save and continue" }).click()
  await page.waitForURL("**/onboarding?step=session")
  await expect(
    page.getByRole("heading", { name: "Academic session", level: 2 })
  ).toBeVisible()

  await page.getByRole("button", { name: "Create session" }).click()
  await expect(step("Academic session")).toHaveAccessibleName(/Done$/)
  await page.getByRole("button", { name: "Continue" }).click()

  await page.waitForURL("**/onboarding?step=curriculum")
  await page
    .getByRole("list", { name: "Curriculum templates" })
    .getByRole("listitem")
    .first()
    .getByRole("button", { name: /^Use this template/ })
    .click()
  // Applying a template creates every class and subject: allow it time.
  await expect(step("Classes and subjects")).toHaveAccessibleName(/Done$/, {
    timeout: 60_000,
  })
  await page.getByRole("button", { name: "Continue" }).click()

  await page.waitForURL("**/onboarding?step=classes")
  await page
    .getByRole("button", { name: /^Add section A to all \d+ classes$/ })
    .click()
  await expect(step("Sections")).toHaveAccessibleName(/Done$/)

  await step("Finish setup").click()
  await page.waitForURL("**/onboarding?step=finish")
  const finish = page.getByRole("button", { name: "Finish setup", exact: true })
  await expect(finish).toBeEnabled()
  await expectAccessible(page)
  await finish.click()

  await page.waitForURL("**/dashboard")
  await settle(page)
  await expect(
    page.getByRole("region", { name: "School overview" })
  ).toBeVisible()
  await expectAccessible(page)
})

test("an owner who skips setup lands on the dashboard with a reminder", async ({
  page,
}) => {
  const school = await createSchool("skip")
  await ownerPage(page, school)
  // Skipping lives on the last step, offered while required steps are open.
  await page.getByRole("button", { name: /^Finish setup/ }).click()
  await page.getByRole("button", { name: "Skip for now" }).click()
  await page.waitForURL("**/dashboard")
  await expect(
    page.getByRole("region", { name: "Finish setting up your school" })
  ).toBeVisible()
})
