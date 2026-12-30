import {
  bff,
  createSchool,
  firstSignIn,
  inviteByPhone,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
  uniquePhone,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F6 (doc/frontend-feature-plan.md 9): a notice to one class reaches its
// guardians and the bell, and its read count updates.

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")

test("a notice to one class reaches its guardian, who is counted as a reader", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  const school = await createSchool("notices")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [
    ["Class 6", 6, [["Rafi", "Ahmed"]]],
    ["Class 7", 7, [["Tania", "Islam"]]],
  ])
  const phone = uniquePhone()
  const guardian = await bff<{ id: string }>(page, "/guardians", {
    method: "POST",
    body: { name: "Karim Ahmed", phone },
  })
  await bff(
    page,
    `/students/${seeded.students["Rafi Ahmed"]!.studentId}/guardians`,
    {
      method: "POST",
      body: { guardianId: guardian.id, relation: "father", isPrimary: true },
    }
  )
  const slip = await bff<{ temporaryPassword: string }>(
    page,
    `/guardians/${guardian.id}/portal-slip`,
    { method: "POST", body: {} }
  )

  await page.goto(school.url("/app/notices"))
  await expect(page.getByText("No notices for you")).toBeVisible()
  await expectAccessible(page)
  await page.getByRole("button", { name: "New notice" }).click()
  const form = page.getByRole("dialog", { name: "New notice" })
  await form.getByLabel("Title").fill("Class 6 picnic")
  await form.getByLabel("Message").fill("Thursday at 9.\nBring lunch.")
  await form.getByLabel("For", { exact: true }).selectOption("Classes")
  await form.getByRole("checkbox", { name: "Class 6" }).click()
  await expect(form.getByText("Reaches 1 person")).toBeVisible()
  await form.getByLabel(/Add a file/).setInputFiles({
    name: "route.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  })
  await expect(
    form.getByRole("button", { name: "Remove route.pdf" })
  ).toBeVisible()
  await expectAccessible(page)
  await form.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByText("Notice published")).toBeVisible()

  // The guardian: in the portal's notices, and by the emailed address.
  const familyContext = await browser.newContext()
  const family = await familyContext.newPage()
  await firstSignIn(family, school.origin, phone, slip.temporaryPassword)
  await expect(family.getByText("Class 6 picnic")).toBeVisible()
  const [notified] = await bff<{ title: string; link: string }[]>(
    family,
    "/notifications"
  )
  expect(notified.title).toContain("Class 6 picnic")
  await family.goto(school.url(notified.link))
  // It opens there, with its file, and that counts as reading it.
  await expect(family).toHaveURL(/\/student\/notices\?notice=/)
  const read = family.getByRole("dialog", { name: "Class 6 picnic" })
  await expect(read.getByText("Bring lunch.")).toBeVisible()
  await expectAccessible(family)
  const file = family.waitForEvent("popup")
  await read.getByRole("button", { name: "route.pdf" }).click()
  await (await file).close()
  await family.keyboard.press("Escape")
  await expect(
    family.getByRole("button", { name: "Notifications", exact: true })
  ).toBeVisible()
  await bff(page, "/notices", {
    method: "POST",
    body: {
      title: "Class 6 photos",
      body: "Wear the uniform.",
      audience: { type: "guardians" },
    },
  })
  await family.reload()
  // The portal's bell, on a phone: it fits, and reading clears the count.
  await family.setViewportSize({ width: 360, height: 740 })
  await family.getByRole("button", { name: "Notifications, 1 unread" }).click()
  const news = family.getByRole("link", { name: /Class 6 photos/ })
  await expect(news).toBeVisible()
  await expectAccessible(family)
  await family.screenshot({ path: test.info().outputPath("bell-portal.png") })
  expect(
    await family.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await news.click()
  await expect(
    family.getByRole("dialog", { name: "Class 6 photos" })
  ).toBeVisible()
  await family.keyboard.press("Escape")
  await expect(
    family.getByRole("button", { name: "Notifications", exact: true })
  ).toBeVisible()
  await expectAccessible(family)
  await family.screenshot({ path: test.info().outputPath("feed-portal.png") })
  // The home links to it too, now as read.
  await family.getByRole("link", { name: "Home" }).click()
  await family
    .getByRole("link", { name: "Class 6 photos", exact: true })
    .click()
  await expect(
    family.getByRole("dialog", { name: "Class 6 photos" })
  ).toBeVisible()
  await familyContext.close()

  // Sent: who has read it, its file, changing it, deleting it.
  await page.getByRole("tab", { name: "Sent and scheduled" }).click()
  // A table on desktop, cards on a phone.
  const list = page.getByRole("main")
  await expect(
    list.getByText("Class 6", { exact: true }).filter({ visible: true })
  ).toHaveCount(1)
  await expectAccessible(page)
  await list.getByRole("button", { name: "Class 6 picnic" }).click()
  const sheet = page.getByRole("dialog", { name: "Class 6 picnic" })
  await expect(sheet.getByText("1 of 1 people have read it")).toBeVisible()
  await expect(sheet.getByText("Karim Ahmed")).toBeVisible()
  await expectAccessible(page)
  const popup = page.waitForEvent("popup")
  await sheet.getByRole("button", { name: "route.pdf" }).click()
  await (await popup).close()
  await sheet.getByRole("button", { name: "Edit" }).click()
  const edit = page.getByRole("dialog", { name: "Change notice" })
  await expect(edit.getByRole("checkbox", { name: "Class 6" })).toBeChecked()
  await edit.getByLabel("Title").fill("Class 6 picnic moved")
  await edit.getByRole("button", { name: "Save" }).click()
  await list.getByRole("button", { name: "Class 6 picnic moved" }).click()
  await page.getByRole("button", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(page.getByText("Class 6 picnic moved")).toHaveCount(0)
})

test("staff open a notice from the bell, and it is then read", async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000)
  const school = await createSchool("bell")
  await ownerPage(page, school)
  await openSchool(page, school)
  const staff = await inviteByPhone(page, "Salma Khatun", "accountant")
  const send = (body: object) =>
    bff(page, "/notices", {
      method: "POST",
      body: { body: "At 2 pm.", ...body },
    })
  await send({ title: "Staff meeting", audience: { type: "staff" } })
  await send({
    title: "Exam week",
    audience: { type: "all" },
    publishAt: new Date(Date.now() + 86_400_000).toISOString(),
  })

  const context = await browser.newContext()
  const desk = await context.newPage()
  await firstSignIn(desk, school.origin, staff.phone, staff.temporaryPassword)
  await desk.getByRole("button", { name: /Notifications, 1 unread/ }).click()
  await expect(desk.getByRole("link", { name: /Staff meeting/ })).toBeVisible()
  await expectAccessible(desk)
  await desk.screenshot({ path: test.info().outputPath("bell-staff.png") })
  await desk.getByRole("link", { name: /Staff meeting/ }).click()
  await expect(desk).toHaveURL(/\/app\/notices\?notice=/)
  const sheet = desk.getByRole("dialog", { name: "Staff meeting" })
  await expect(sheet.getByText("At 2 pm.")).toBeVisible()
  await expectAccessible(desk)
  await desk.keyboard.press("Escape")
  const row = desk
    .getByRole("list", { name: "For you" })
    .getByRole("button", { name: "Staff meeting", exact: true })
  await expect(row).toBeVisible()
  // Reading a notice in the feed clears its notification too.
  await send({ title: "Fire drill", audience: { type: "staff" } })
  await desk.reload()
  await expect(
    desk.getByRole("button", { name: "Notifications, 1 unread" })
  ).toBeVisible()
  await desk.keyboard.press("Escape")
  await desk.goto(school.url("/app/notices"))
  await desk
    .getByRole("list", { name: "For you" })
    .getByRole("button", { name: /^Fire drill/ })
    .click()
  await expect(desk.getByRole("dialog", { name: "Fire drill" })).toBeVisible()
  await desk.keyboard.press("Escape")
  await expect(
    desk.getByRole("button", { name: "Notifications", exact: true })
  ).toBeVisible()
  // The scheduled one waits; an accountant checks notices, not writes them.
  await expect(desk.getByText("Exam week")).toBeHidden()
  await expect(desk.getByRole("button", { name: "New notice" })).toBeHidden()
  await context.close()

  // On a phone the owner finds the scheduled one and sends it now.
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(school.url("/app/notices?view=sent"))
  await settle(page)
  await page.getByLabel("Status").selectOption("Scheduled")
  await page.getByRole("button", { name: "Exam week" }).click()
  await expect(
    page.getByRole("dialog").getByText(/^Reaches \d+ people$/)
  ).toBeVisible()
  await page.getByRole("button", { name: "Edit" }).click()
  const form = page.getByRole("dialog", { name: "Change notice" })
  await expect(form.getByLabel("Date and time")).not.toHaveValue("")
  await expectAccessible(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await form.getByText("Publish now").click()
  await form.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByText("Notice published")).toBeVisible()
})

test("the delivery log shows who got a notice, and its text", async ({
  page,
}) => {
  test.setTimeout(150_000)
  const school = await createSchool("log")
  await ownerPage(page, school)
  await openSchool(page, school)
  for (const title of ["Sports day", "Exam week"]) {
    await bff(page, "/notices", {
      method: "POST",
      body: { title, body: `${title}: be on time.`, audience: { type: "all" } },
    })
  }

  await page.goto(school.url("/app/communication/log"))
  const main = page.getByRole("main")
  await page.getByLabel("Channel").selectOption("Email")
  await main.getByRole("searchbox").fill("sports")
  await expect(main.getByRole("button", { name: /Exam week/ })).toHaveCount(0)
  // The email goes out by itself while the page is open.
  await expect(
    main.getByText("Sent", { exact: true }).filter({ visible: true })
  ).toHaveCount(1, { timeout: 30_000 })
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("log.png") })
  await main.getByRole("button", { name: /Sports day/ }).click()
  const sheet = page.getByRole("dialog", { name: /Sports day/ })
  await expect(sheet.getByText("Sports day: be on time.")).toBeVisible()
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("log-sheet.png") })
  await page.keyboard.press("Escape")

  await page.setViewportSize({ width: 360, height: 740 })
  await page.reload()
  await settle(page)
  await expect(
    main.getByRole("button", { name: /Sports day/ }).filter({ visible: true })
  ).toHaveCount(1)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await page.getByLabel("From").fill("2020-01-01")
  await page.getByLabel("Until").fill("2020-01-31")
  await expect(main.getByRole("button", { name: /Sports day/ })).toHaveCount(0)
})

test("a school's own wording goes out, until it is reset", async ({ page }) => {
  test.setTimeout(150_000)
  const school = await createSchool("templates")
  await ownerPage(page, school)
  await openSchool(page, school)
  const titles = async (title: string) => {
    await bff(page, "/notices", {
      method: "POST",
      body: { title, body: "At 9.", audience: { type: "all" } },
    })
    const mine = await bff<{ title: string }[]>(page, "/notifications")
    return mine.map((n) => n.title)
  }

  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(school.url("/app/communication/templates"))
  await page.getByRole("button", { name: "Edit Notice, In the app" }).click()
  await settle(page)
  const form = page.getByRole("dialog", { name: "Edit Notice" })
  await form.getByLabel("Title").fill("From the head: ")
  await form.getByRole("button", { name: /^Notice title/ }).click()
  await expect(form.getByLabel("Title")).toHaveValue("From the head: {title}")
  await expect(form.getByText("From the head: Sports day")).toBeVisible()
  await expectAccessible(page)
  await page.screenshot({ path: test.info().outputPath("template-form.png") })
  await form.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText("Your wording")).toBeVisible()
  await expect(form).toBeHidden()
  await expectAccessible(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  expect(await titles("Pen day")).toContain("From the head: Pen day")

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({ path: test.info().outputPath("templates.png") })
  await page.getByRole("button", { name: /^Use default for/ }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Use default" })
    .click()
  await expect(page.getByText("Your wording")).toBeHidden()
  expect(await titles("Ink day")).toContain("Notice: Ink day")
})
