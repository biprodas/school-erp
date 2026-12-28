import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
  waitForJob,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"
import type { Page } from "@playwright/test"

// F4 (doc/frontend-feature-plan.md 7): what the school charges.

/**
 * A school with Nusrat Jahan in Class 6 and this month billed: one
 * ৳1,500 tuition line.
 */
async function billedSchool(page: Page, name: string) {
  const school = await createSchool(name)
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Nusrat", "Jahan"]]]])
  const head = await bff<{ id: string }>(page, "/fee-heads", {
    method: "POST",
    body: { name: "Tuition", frequency: "monthly" },
  })
  await bff(page, "/fee-structures", {
    method: "POST",
    body: {
      name: "Class 6 fees",
      academicYearId: seeded.yearId,
      classId: seeded.classes["Class 6"],
      items: [{ feeHeadId: head.id, amount: 150_000 }],
    },
  })
  const run = await bff<{ id: string }>(page, "/invoices/generate", {
    method: "POST",
    body: {},
  })
  await waitForJob(page, run.id)
  return { school, studentId: seeded.students["Nusrat Jahan"].studentId }
}

test("fee heads, a class's fees and the billing days are set up", async ({
  page,
}) => {
  const school = await createSchool("fees")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, [["Rafi", "Ahmed"]]]])

  // A monthly head.
  await page.goto(school.url("/app/fees/setup"))
  await settle(page)
  await page.getByRole("button", { name: "Add fee head" }).click()
  const headSheet = page.getByRole("dialog", { name: "Add fee head" })
  await headSheet.getByLabel("Name", { exact: true }).fill("Tuition")
  await headSheet.getByRole("button", { name: "Add", exact: true }).click()
  const heads = page.getByRole("list", { name: "Fee heads" })
  await expect(heads).toContainText("Tuition")
  await expect(heads).toContainText("Monthly")
  await expectAccessible(page)

  // Class 6 pays ৳1,500.50 a month.
  await page.goto(
    school.url(
      `/app/fees/setup?tab=structures&session=${seeded.yearId}&class=${seeded.classes["Class 6"]}`
    )
  )
  await settle(page)
  await page.getByRole("button", { name: "Add class fees" }).click()
  const sheet = page.getByRole("dialog", { name: "Add class fees" })
  await sheet.getByLabel("Name", { exact: true }).fill("Class 6 fees")
  await sheet
    .getByLabel("Fee head")
    .selectOption({ label: "Tuition · Monthly" })
  await sheet.getByLabel("Amount (৳)").fill("1,500.50")
  await expect(sheet.getByText("Total: ৳1,500.50")).toBeVisible()
  await sheet.getByRole("button", { name: "Add", exact: true }).click()
  const fees = page.getByRole("list", { name: "Class fees" })
  await expect(fees).toContainText("Class 6 fees")
  await expect(fees).toContainText("৳1,500.50")
  await expectAccessible(page)

  // Invoices are made on the 5th and fall due on the 15th.
  await page.getByRole("tab", { name: "Billing days" }).click()
  const billing = page.getByLabel("Billing day", { exact: true })
  await expect(billing).not.toHaveValue("")
  await billing.fill("5")
  await page.getByLabel("Due day").fill("15")
  await page.getByRole("button", { name: "Save billing days" }).click()
  await expect(page.getByText("Billing days saved")).toBeVisible()
  await page.reload()
  await settle(page)
  await expect(page.getByLabel("Due day")).toHaveValue("15")
  await expectAccessible(page)
})

test("a month is previewed, billed, and an invoice cancelled", async ({
  page,
}) => {
  const school = await createSchool("billing")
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
  const head = await bff<{ id: string }>(page, "/fee-heads", {
    method: "POST",
    body: { name: "Tuition", frequency: "monthly" },
  })
  await bff(page, "/fee-structures", {
    method: "POST",
    body: {
      name: "Class 6 fees",
      academicYearId: seeded.yearId,
      classId: seeded.classes["Class 6"],
      items: [{ feeHeadId: head.id, amount: 150_000 }],
    },
  })

  // This month: the preview, then the run.
  await page.goto(school.url("/app/fees/invoices"))
  await settle(page)
  await page.getByRole("button", { name: "Bill a month" }).first().click()
  const sheet = page.getByRole("dialog", { name: "Bill a month" })
  await sheet.getByRole("button", { name: "Preview" }).click()
  const preview = sheet.getByRole("table", { name: /would bill$/ })
  await expect(preview.getByRole("row", { name: /Class 6/ })).toContainText(
    "৳3,000.00"
  )
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Bill 2 students" }).click()
  await expect(sheet.getByText("2 invoices made, 2 lines in all.")).toBeVisible(
    {
      timeout: 30_000,
    }
  )
  await sheet.getByRole("button", { name: "Show the invoices" }).click()

  // The month's invoices (a table row, or a card on phones); Rafi's is
  // cancelled with a reason.
  const rafi = page
    .locator("tr, li")
    .filter({ hasText: "Rafi Ahmed", visible: true })
    .first()
  await expect(
    page.locator("tr, li").filter({ hasText: "Nusrat Jahan", visible: true })
  ).toHaveCount(1)
  await rafi.getByRole("button", { name: /^INV/ }).click()
  const invoice = page.getByRole("dialog", { name: /^Invoice INV/ })
  await expect(invoice).toContainText("Tuition")
  await expect(invoice).toContainText("৳1,500.00")
  await expectAccessible(page)
  await invoice.getByRole("button", { name: "Cancel invoice" }).click()
  const dialog = page.getByRole("alertdialog")
  await dialog.getByLabel("Reason").fill("Billed by mistake")
  await dialog.getByRole("button", { name: "Cancel invoice" }).click()
  await expect(dialog).toBeHidden()
  await expect(invoice).toContainText("Cancelled")
  await expect(invoice).toContainText("Billed by mistake")
})

test("a partial payment is collected at the counter and its receipt printed", async ({
  page,
}) => {
  const { school } = await billedSchool(page, "counter")

  // Found by name; ৳1,000 of the ৳1,500 owed is paid in cash.
  await page.goto(school.url("/app/fees/collect"))
  await settle(page)
  await page
    .getByRole("combobox", { name: "Student", exact: true })
    .fill("Nusrat")
  await page.getByRole("option", { name: /Nusrat Jahan/ }).click()
  const dues = page.getByRole("table", { name: "What Nusrat Jahan owes" })
  await expect(dues).toContainText("৳1,500.00")
  await page.getByLabel("Amount received (৳)").fill("1000")
  await expect(
    page.getByText(
      "Settles 1 line, oldest first. ৳500.00 still owed after this."
    )
  ).toBeVisible()
  await expectAccessible(page)
  await page.getByRole("button", { name: "Collect ৳1,000.00" }).click()

  await expect(
    page.getByRole("heading", { name: /^Receipt .+ saved$/ })
  ).toBeVisible()
  await expect(page.getByText("Still owes ৳500.00.")).toBeVisible()
  await expectAccessible(page)
  await page.getByRole("button", { name: "Print receipt" }).click()
  await expect(
    page.getByRole("button", { name: "Download", exact: true })
  ).toBeVisible({
    timeout: 60_000,
  })

  // The invoice shows the part payment.
  await page.goto(school.url("/app/fees/invoices?status=partially_paid"))
  await settle(page)
  await expect(
    page.locator("tr, li").filter({ hasText: "Nusrat Jahan", visible: true })
  ).toContainText("৳500.00")
})

test("a receipt is cancelled with a reason and its payment is owed again", async ({
  page,
}) => {
  const { school, studentId } = await billedSchool(page, "receipts")
  const receipt = await bff<{ number: string }>(page, "/payments", {
    method: "POST",
    body: {
      studentId,
      channel: "cheque",
      amount: 150_000,
      reference: "CHQ-77",
    },
  })

  await page.goto(school.url("/app/fees/payments"))
  await settle(page)
  const row = page
    .locator("tr, li")
    .filter({ hasText: receipt.number, visible: true })
  await expect(row).toContainText("Nusrat Jahan")
  await expect(row).toContainText("৳1,500.00")
  await expectAccessible(page)
  await row.getByRole("button", { name: receipt.number }).click()

  const sheet = page.getByRole("dialog", { name: `Receipt ${receipt.number}` })
  await expect(
    sheet.getByRole("table", { name: "What this payment settled" })
  ).toContainText("Tuition")
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Cancel receipt" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByLabel("Reason").fill("Cheque bounced")
  await confirm.getByRole("button", { name: "Cancel receipt" }).click()
  await expect(confirm).toBeHidden()
  await expect(sheet).toContainText(/Cancelled .+: Cheque bounced/)
  await expect(
    sheet.getByRole("button", { name: "Cancel receipt" })
  ).toBeHidden()

  // The invoice is owed in full again.
  await page.goto(school.url("/app/fees/invoices?status=open"))
  await settle(page)
  await expect(
    page.locator("tr, li").filter({ hasText: "Nusrat Jahan", visible: true })
  ).toContainText("৳1,500.00")
})

test("a student's fees tab shows the statement and payments", async ({
  page,
}) => {
  const { school, studentId } = await billedSchool(page, "statement")
  const receipt = await bff<{ number: string }>(page, "/payments", {
    method: "POST",
    body: { studentId, channel: "cash", amount: 60_000 },
  })

  await page.goto(school.url(`/app/students/${studentId}?tab=fees`))
  await settle(page)
  const summary = page.getByRole("region", { name: "Fee summary" })
  await expect(summary).toContainText("৳1,500.00")
  await expect(summary).toContainText("Owed৳900.00")
  await expect(page.getByRole("table", { name: "Invoices" })).toContainText(
    "Part paid"
  )
  await expect(page.getByRole("table", { name: "Payments" })).toContainText(
    receipt.number
  )
  await expectAccessible(page)
  await page.getByRole("link", { name: "Collect fees" }).click()
  await expect(page).toHaveURL(/\/app\/fees\/collect\?student=/)
})

test("a waiver is asked for on an invoice and approved from the badge", async ({
  page,
}, testInfo) => {
  const { school, studentId } = await billedSchool(page, "approvals")
  const statement = await bff<{ invoices: { id: string; number: string }[] }>(
    page,
    `/invoices/statement/${studentId}`
  )
  const invoice = statement.invoices[0]

  await page.goto(school.url(`/app/fees/invoices?invoice=${invoice.id}`))
  await settle(page)
  const sheet = page.getByRole("dialog", { name: `Invoice ${invoice.number}` })
  await sheet.getByRole("button", { name: "Request adjustment" }).click()
  const form = page.getByRole("dialog", {
    name: `Adjust invoice ${invoice.number}`,
  })
  await form.getByLabel("Kind").selectOption("waiver")
  await form.getByLabel("Amount (৳)").fill("100")
  await form.getByLabel("Reason").fill("Flood in the family")
  await expectAccessible(page)
  await form.getByRole("button", { name: "Send for approval" }).click()
  await expect(form).toBeHidden()
  await expect(
    sheet.getByRole("region", { name: "Adjustments" })
  ).toContainText("Waiting")

  await page.goto(school.url("/app/fees/approvals"))
  await settle(page)
  // The sidebar counts what waits for approval (behind the menu on phones).
  const mobile = testInfo.project.name === "mobile"
  if (mobile)
    await page.getByRole("button", { name: "Show or hide the menu" }).click()
  await expect(
    page
      .getByRole("navigation", { name: "Main menu" })
      .getByRole("link", { name: /Approvals\s*1\s*request waiting/ })
  ).toBeVisible()
  if (mobile) await page.keyboard.press("Escape")
  const row = page
    .locator("tr, li")
    .filter({ hasText: "Flood in the family", visible: true })
  await expect(row).toContainText("Owes ৳100.00 less")
  await expectAccessible(page)
  await row.getByRole("button", { name: /^Approve/ }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Approve" })
    .click()
  await expect(page.getByRole("link", { name: /request waiting/ })).toHaveCount(
    0
  )

  await page.goto(school.url(`/app/students/${studentId}?tab=fees`))
  await settle(page)
  await expect(page.getByRole("region", { name: "Fee summary" })).toContainText(
    "Owed৳1,400.00"
  )
})

test("an expense is recorded with its bill, voided, and the cash book balances", async ({
  page,
}) => {
  const school = await createSchool("expenses")
  await ownerPage(page, school)
  await openSchool(page, school)

  await page.goto(school.url("/app/expenses"))
  await settle(page)
  await page.getByRole("button", { name: "Categories" }).click()
  const categories = page.getByRole("dialog", { name: "Categories" })
  await categories.getByLabel("New category").fill("Stationery")
  await categories.getByRole("button", { name: "Add" }).click()
  await expect(categories.locator("li")).toContainText(["Stationery"])
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Record expense" }).first().click()
  const form = page.getByRole("dialog", { name: "Record expense" })
  await form.getByLabel("Amount (৳)").fill("250")
  await form.getByLabel("Note (optional)").fill("Exam papers")
  await form.getByLabel("Bills and receipts").setInputFiles({
    name: "bill.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
  })
  await expectAccessible(page)
  await form.getByRole("button", { name: "Record" }).click()
  await expect(form).toBeHidden()

  const row = page
    .locator("tr, li")
    .filter({ hasText: "Exam papers", visible: true })
  await expect(row).toContainText("৳250.00")
  await row.getByRole("button").first().click()
  // Not the "Voucher voided" toast, also a dialog.
  const sheet = page.getByRole("dialog", { name: /^Voucher EXP-/ })
  await expect(sheet.getByRole("link", { name: "bill.pdf" })).toBeVisible()
  await expectAccessible(page)
  await sheet.getByRole("button", { name: "Void voucher" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByLabel("Reason").fill("Entered twice")
  await confirm.getByRole("button", { name: "Void voucher" }).click()
  await expect(sheet).toContainText("Entered twice")

  await page.goto(school.url("/app/ledger"))
  await settle(page)
  const summary = page.getByRole("region", { name: "Balances" })
  await expect(summary).toContainText("Money out৳250.00")
  await expect(summary).toContainText("Money in৳250.00")
  await expect(summary).toContainText("Closing balance৳0.00")
  await expectAccessible(page)
})

test("the due list and the day's collection match a part payment and a cancelled receipt", async ({
  page,
}) => {
  const { school, studentId } = await billedSchool(page, "reports")
  await bff(page, "/payments", {
    method: "POST",
    body: { studentId, channel: "cash", amount: 100_000 },
  })
  const wrong = await bff<{ id: string; number: string }>(page, "/payments", {
    method: "POST",
    body: { studentId, channel: "cash", amount: 20_000 },
  })
  await bff(page, `/receipts/${wrong.id}/cancel`, {
    method: "POST",
    body: { reason: "Wrong student" },
  })

  // ৳1,500 billed, ৳1,000 paid: ৳500 still owed.
  await page.goto(school.url("/app/fees/reports"))
  await settle(page)
  const dues = page.getByRole("table", { name: "Due list" })
  await expect(
    dues.locator("tr").filter({ hasText: "Nusrat Jahan" })
  ).toContainText("৳500.00")
  await expect(page.getByText("1 student owes on")).toBeVisible()
  await expectAccessible(page)

  // The day: ৳1,000 in cash, the cancelled ৳200 listed but not counted.
  await page.getByRole("tab", { name: "Daily collection" }).click()
  await settle(page)
  const summary = page.locator("dl").first()
  await expect(summary).toContainText("Collected৳1,000.00")
  await expect(summary).toContainText("Valid receipts1")
  const cancelled = page
    .locator("tr")
    .filter({ hasText: wrong.number, visible: true })
  await expect(cancelled).toContainText("Cancelled")
  await expect(page.getByText("৳200.00 cancelled, not counted")).toBeVisible()
  await expectAccessible(page)

  // Collection against demand agrees: ৳1,000 of ৳1,500.
  await page.getByRole("tab", { name: "Collection vs demand" }).click()
  await settle(page)
  const demand = page.getByRole("table", { name: "Collection vs demand" })
  await expect(demand.locator("tfoot")).toContainText("৳1,500.00")
  await expect(demand.locator("tfoot")).toContainText("৳1,000.00")
  await expect(demand.locator("tfoot")).toContainText("৳500.00")
})
