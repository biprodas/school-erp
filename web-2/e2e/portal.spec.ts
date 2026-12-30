import { approveMarks, openExam } from "./support/exams"
import {
  bff,
  createSchool,
  firstSignIn,
  linkGuardian,
  openSchool,
  ownerPage,
  roleId,
  seedSchool,
  schoolDay,
  settle,
  uniquePhone,
  type School,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// Section 9: a guardian lands on /student. M8: two children here, one at
// another school reached without signing in again.

test("a guardian picks between children and moves to another school signed in", async ({
  page,
  browser,
}) => {
  test.slow()
  const phone = uniquePhone()
  const a: School = await createSchool("portal-a")
  const b: School = await createSchool("portal-b")

  // School A first: it makes the guardian's account. A membership made
  // for a brand-new phone-only account stays pending until that first
  // sign-in (backend behaviour), so the account must exist before school
  // B links it, or B won't be listed until the guardian signs in there.
  const ownerA = await browser.newPage()
  await ownerPage(ownerA, a)
  const seededA = await seedSchool(ownerA, [
    ["Class 6", 6, [["Rafi", "Ahmed"]]],
    ["Class 3", 3, [["Nusrat", "Ahmed"]]],
  ])
  const rafi = seededA.students["Rafi Ahmed"]!.studentId
  const guardianId = await linkGuardian(ownerA, phone, [
    rafi,
    seededA.students["Nusrat Ahmed"]!.studentId,
  ])
  const slip = await bff<{ temporaryPassword: string }>(
    ownerA,
    `/guardians/${guardianId}/portal-slip`,
    { method: "POST", body: {} }
  )
  await ownerA.close()
  const ownerB = await browser.newPage()
  await ownerPage(ownerB, b)
  const seededB = await seedSchool(ownerB, [
    ["Class 9", 9, [["Tania", "Ahmed"]]],
  ])
  await linkGuardian(ownerB, phone, [
    seededB.students["Tania Ahmed"]!.studentId,
  ])
  await ownerB.close()

  await firstSignIn(page, a.origin, phone, slip.temporaryPassword)
  await expect(page).toHaveURL(/\/student$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Nusrat Ahmed"
  )
  await expectAccessible(page)

  await page.getByLabel("Choose a child").selectOption(rafi)
  await expect(page).toHaveURL(new RegExp(`/student\\?child=${rafi}$`))
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rafi Ahmed")
  await page.reload()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rafi Ahmed")

  // Sections keep the child; the staff app stays closed.
  const sections = page.getByRole("navigation", { name: "Sections" })
  await sections.getByRole("link", { name: "Fees" }).press("Enter")
  await expect(page).toHaveURL(new RegExp(`/student/fees\\?child=${rafi}$`))
  await expect(page.getByText("Nothing due")).toBeVisible()
  await expectAccessible(page)
  await page.goto(a.url("/app"))
  await expect(page).toHaveURL(/\/student$/)
  await settle(page)

  await page.getByRole("button", { name: /Account menu for/ }).click()
  const other = page.getByRole("menuitem", { name: new RegExp(b.name) })
  await expect(other).toContainText("Tania Ahmed")
  await other.click()
  await page.waitForURL(`${b.origin}/student**`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Tania Ahmed"
  )
  await expect(page.getByLabel("Choose a child")).toHaveCount(0)
})

test("a guardian sees each child's month of attendance", async ({
  page,
  browser,
}) => {
  test.slow()
  const phone = uniquePhone()
  const school = await createSchool("portal-attendance")
  const owner = await browser.newPage()
  await ownerPage(owner, school)
  const seeded = await seedSchool(owner, [
    [
      "Class 6",
      6,
      [
        ["Rafi", "Ahmed"],
        ["Nusrat", "Ahmed"],
      ],
    ],
  ])
  const rafi = seeded.students["Rafi Ahmed"]!
  const guardianId = await linkGuardian(owner, phone, [
    rafi.studentId,
    seeded.students["Nusrat Ahmed"]!.studentId,
  ])
  const slip = await bff<{ temporaryPassword: string }>(
    owner,
    `/guardians/${guardianId}/portal-slip`,
    { method: "POST", body: {} }
  )
  const day = schoolDay()
  await bff(
    owner,
    `/attendance/sections/${seeded.sections["Class 6"]}?date=${day}`,
    {
      method: "PUT",
      body: {
        records: [{ enrollmentId: rafi.enrollmentId, status: "absent" }],
      },
    }
  )
  await owner.close()

  await firstSignIn(page, school.origin, phone, slip.temporaryPassword)
  await settle(page)
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
  })
  const family = await context.newPage()
  await family.setViewportSize({ width: 360, height: 740 })
  await family.goto(
    school.url(
      `/student/attendance?child=${rafi.studentId}&month=${day.slice(0, 7)}`
    )
  )
  await settle(family)
  const main = family.getByRole("main")
  await expect(main.getByText("How Rafi Ahmed attended")).toBeVisible()
  const calendar = main.getByRole("table")
  await expect(calendar.getByRole("cell", { name: /Absent/ })).toHaveCount(1)
  await expect(main.getByText("Present 0 of 1 day")).toHaveCount(2)
  await expectAccessible(family)
  expect(
    await family.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await family.screenshot({
    path: test.info().outputPath("attendance.png"),
    fullPage: true,
  })

  // The other child, on the same page: present that day.
  await family
    .getByLabel("Choose a child")
    .selectOption(seeded.students["Nusrat Ahmed"]!.studentId)
  await expect(main.getByText("How Nusrat Ahmed attended")).toBeVisible()
  await expect(calendar.getByRole("cell", { name: /Present/ })).toHaveCount(1)
  await expect(main.getByText("100%")).toHaveCount(2)

  await family.setViewportSize({ width: 1280, height: 800 })
  await family.screenshot({
    path: test.info().outputPath("attendance-wide.png"),
    fullPage: true,
  })
  await context.close()
})

test("a guardian opens published results until dues hold them back, then the fees", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000)
  const phone = uniquePhone()
  const school = await createSchool("portal-results")
  const owner = await browser.newPage()
  await ownerPage(owner, school)
  const { seeded, examId } = await openExam(owner)
  const { studentId } = seeded.students["Nusrat Jahan"]!
  const guardianId = await linkGuardian(owner, phone, [studentId])
  const post = <T = { id: string }>(path: string, body: object = {}) =>
    bff<T>(owner, path, { method: "POST", body })
  const slip = await post<{ temporaryPassword: string }>(
    `/guardians/${guardianId}/portal-slip`
  )
  await approveMarks(owner, examId, (_, part) =>
    part === "written" ? 80 : part === "cq" ? 56 : 24
  )
  const definition = async () =>
    (
      await bff<{ id: string; status: { current: boolean } }[]>(
        owner,
        `/result-definitions?examId=${examId}`
      )
    )[0]!
  await expect
    .poll(async () => (await definition()).status.current, { timeout: 20_000 })
    .toBe(true)
  const { id } = await definition()
  await post(`/result-definitions/${id}/publish`)
  const job = await post(`/result-definitions/${id}/report-cards`, {
    sectionId: seeded.sections["Class 9"],
  })
  await expect
    .poll(
      async () =>
        (await bff<{ status: string }>(owner, `/jobs/${job.id}`)).status,
      { timeout: 60_000 }
    )
    .toBe("succeeded")

  await firstSignIn(page, school.origin, phone, slip.temporaryPassword)
  await settle(page)
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
  })
  const family = await context.newPage()
  await family.setViewportSize({ width: 360, height: 740 })
  await family.goto(school.url(`/student/results?child=${studentId}`))
  await settle(family)
  const list = family.getByRole("list", { name: "Published results" })
  await expect(list).toContainText("GPA 5.00")
  await expectAccessible(family)
  await list.getByRole("button", { name: "Half-yearly exam" }).click()
  const marks = family.getByRole("table", { name: "Marks of Nusrat Jahan" })
  await expect(marks.getByRole("row", { name: /Physics/ })).toContainText(
    "CQ 56 · MCQ 24"
  )
  await expectAccessible(family)
  expect(
    await family.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await family.screenshot({
    path: test.info().outputPath("result.png"),
    fullPage: true,
  })
  const card = family.waitForEvent("download")
  await family.getByRole("button", { name: "Download report card" }).click()
  expect((await card).suggestedFilename()).toMatch(/^report-card-.*\.pdf$/)
  await family.goBack()
  await expect(list).toBeVisible()

  // An overdue bill, in a school that holds results for dues.
  await bff(owner, "/settings/fees", {
    method: "PATCH",
    body: { blockResultsOnDues: true },
  })
  await post("/invoices", {
    studentId,
    dueDate: `${schoolDay().slice(0, 4)}-01-01`,
    lines: [{ description: "Session fee", amount: 50_000 }],
  })
  await family.reload()
  await expect(family.getByText("Results are on hold")).toBeVisible()
  await expectAccessible(family)
  await family.getByRole("link", { name: "See fees" }).click()
  await expect(family).toHaveURL(
    new RegExp(`/student/fees\\?child=${studentId}$`)
  )

  // The bill, half paid at the office, and the payment's receipt.
  const bills = family.getByRole("region", { name: "To pay" })
  await expect(bills.getByText("Overdue")).toBeVisible()
  const receipt = await post<{ number: string }>("/payments", {
    studentId,
    channel: "cash",
    amount: 20_000,
  })
  await family.reload()
  await expect(
    family.getByRole("region", { name: "Amount due" })
  ).toContainText("300.00")
  await bills.getByText("Part paid").click()
  await expect(bills.getByText("Session fee")).toBeVisible()
  await expectAccessible(family)
  expect(
    await family.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await family.screenshot({
    path: test.info().outputPath("fees.png"),
    fullPage: true,
  })
  await family
    .getByRole("button", { name: `Receipt ${receipt.number}` })
    .click()
  const ready = family.getByRole("button", { name: "Download" })
  await expect(ready).toBeVisible({ timeout: 60_000 })
  await expectAccessible(family)
  const pdf = family.waitForEvent("download")
  await ready.click()
  expect((await pdf).suggestedFilename()).toMatch(/\.pdf$/)
  await context.close()
  await owner.close()
})

test("a guardian applies for leave and the class teacher answers", async ({
  page,
  browser,
}) => {
  test.slow()
  const phone = uniquePhone()
  const school = await createSchool("portal-leave")
  const owner = await browser.newPage()
  await ownerPage(owner, school)
  await openSchool(owner, school)
  const seeded = await seedSchool(owner, [
    ["Class 6", 6, [["Rafi", "Ahmed"]]],
    ["Class 3", 3, [["Nusrat", "Ahmed"]]],
  ])
  const rafi = seeded.students["Rafi Ahmed"]!.studentId
  const nusrat = seeded.students["Nusrat Ahmed"]!.studentId
  const guardianId = await linkGuardian(owner, phone, [rafi, nusrat])
  const slip = await bff<{ temporaryPassword: string }>(
    owner,
    `/guardians/${guardianId}/portal-slip`,
    { method: "POST", body: {} }
  )

  // Rafi's class teacher, with their own sign-in.
  const teacherPhone = uniquePhone()
  const employee = await bff<{ id: string }>(owner, "/employees", {
    method: "POST",
    body: { firstName: "Salma", lastName: "Begum", phone: teacherPhone },
  })
  const invite = await bff<{ temporaryPassword: string }>(
    owner,
    `/employees/${employee.id}/invite`,
    {
      method: "POST",
      body: { roleIds: [await roleId(owner, "class_teacher")] },
    }
  )
  await bff(owner, "/class-teachers", {
    method: "POST",
    body: {
      sectionId: seeded.sections["Class 6"],
      employeeId: employee.id,
      isPrimary: true,
    },
  })
  await owner.close()

  await firstSignIn(page, school.origin, phone, slip.temporaryPassword)
  await settle(page)
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
  })
  const family = await context.newPage()
  await family.setViewportSize({ width: 360, height: 740 })
  await family.goto(school.url(`/student?child=${rafi}`))
  await settle(family)
  await family.getByRole("link", { name: "Apply for leave" }).click()
  await expect(family).toHaveURL(
    new RegExp(`/student/attendance/leave\\?child=${rafi}$`)
  )
  await expect(family.getByText("No leave requests")).toBeVisible()
  await expectAccessible(family)

  // Closing a form with something written asks first.
  await family.getByRole("button", { name: "Apply for leave" }).click()
  const form = family.getByRole("dialog", { name: "Leave for Rafi Ahmed" })
  await form.getByLabel("Reason").fill("Fever since last night")
  await form.getByRole("button", { name: "Cancel" }).click()
  const discard = family.getByRole("alertdialog")
  await expect(discard).toBeVisible()
  await family.keyboard.press("Escape")
  await expect(discard).toBeHidden()
  await form.locator('input[type="file"]').setInputFiles({
    name: "doctor.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  })
  await expect(form.getByText("doctor.pdf")).toBeVisible()
  await expectAccessible(family)
  await family.screenshot({ path: test.info().outputPath("leave-form.png") })
  await form.getByRole("button", { name: "Send request" }).click()
  await expect(
    family.getByText("Request sent to the class teacher", { exact: true })
  ).toBeVisible()
  await expect(form).toBeHidden()
  const requests = family.getByRole("list", { name: "Leave requests" })
  await expect(requests).toContainText("Waiting")
  await expect(
    requests.getByRole("button", { name: "Open file" })
  ).toBeVisible()

  // The same day again is refused, in words.
  await family.getByRole("button", { name: "Apply for leave" }).click()
  await form.getByLabel("Reason").fill("Fever")
  await form.getByRole("button", { name: "Send request" }).click()
  await expect(
    form.getByText("Another request already covers some of these days.")
  ).toBeVisible()
  await form.getByRole("button", { name: "Cancel" }).click()
  await family
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard" })
    .click()
  await expect(form).toBeHidden()

  // The class teacher finds it, with its file, and approves.
  const staff = await browser.newContext()
  const teacher = await staff.newPage()
  await firstSignIn(
    teacher,
    school.origin,
    teacherPhone,
    invite.temporaryPassword
  )
  await teacher.goto(school.url("/app/attendance/leaves"))
  await settle(teacher)
  const main = teacher.getByRole("main")
  await expect(main).toContainText("Fever since last night")
  await teacher
    .getByRole("button", { name: "Approve leave for Rafi Ahmed" })
    .first()
    .click()
  await teacher
    .getByRole("alertdialog")
    .getByRole("button", { name: "Approve" })
    .click()
  await expect(teacher.getByText("Leave approved")).toBeVisible()
  await staff.close()

  await family.reload()
  await expect(requests).toContainText("Approved")
  await expect(requests.getByRole("button", { name: "Withdraw" })).toHaveCount(
    0
  )
  await expectAccessible(family)
  expect(
    await family.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    )
  ).toBe(true)
  await family.screenshot({
    path: test.info().outputPath("leave.png"),
    fullPage: true,
  })

  // The other child has their own list; a waiting request can be withdrawn.
  await family.getByLabel("Choose a child").selectOption(nusrat)
  await expect(family.getByText("No leave requests")).toBeVisible()
  await family.getByRole("button", { name: "Apply for leave" }).click()
  const hers = family.getByRole("dialog", { name: "Leave for Nusrat Ahmed" })
  await hers.getByLabel("Reason").fill("Family wedding")
  await hers.getByRole("button", { name: "Send request" }).click()
  await expect(hers).toBeHidden()
  await requests.getByRole("button", { name: "Withdraw" }).click()
  await family
    .getByRole("alertdialog")
    .getByRole("button", { name: "Withdraw" })
    .click()
  await expect(requests).toContainText("Withdrawn")
  await context.close()
})
