import {
  bff,
  createSchool,
  openSchool,
  ownerPage,
  seedSchool,
  settle,
} from "./support/school"
import { expect, expectAccessible, test } from "./support/test"

// F1 (doc/frontend-feature-plan.md 4): shifts, rooms and periods, and a
// shift that fees depend on staying put.

test("shifts, rooms and periods are set up and kept when in use", async ({
  page,
}) => {
  const school = await createSchool("places")
  await ownerPage(page, school)
  await openSchool(page, school)
  const seeded = await seedSchool(page, [["Class 6", 6, []]])

  await page.goto(school.url("/dashboard/academics/shifts-rooms"))
  await settle(page)

  // Toasts are dialogs too: find each sheet by its title.
  await page.getByRole("button", { name: "Add shift" }).click()
  const shift = page.getByRole("dialog", { name: "Add shift" })
  await shift.getByLabel("Name").fill("Morning")
  await shift.getByLabel("Starts").fill("12:00")
  await shift.getByLabel("Ends").fill("07:00")
  await shift.getByRole("button", { name: "Add" }).click()
  await expect(
    shift.getByText("The end must come after the start")
  ).toBeVisible()
  await shift.getByLabel("Starts").fill("07:00")
  await shift.getByLabel("Ends").fill("12:00")
  await shift.getByRole("button", { name: "Add" }).click()
  await expect(shift).toBeHidden()
  const shifts = page.getByRole("list", { name: "Shifts" })
  await expect(shifts).toContainText("Morning")
  await expect(shifts).toContainText("07:00–12:00")

  await page.getByRole("button", { name: "Add room" }).click()
  const room = page.getByRole("dialog", { name: "Add room" })
  await room.getByLabel("Name").fill("Lab 1")
  await room.getByLabel("Kind").selectOption("lab")
  await room.getByLabel("Seats (optional)").fill("30")
  await room.getByRole("button", { name: "Add" }).click()
  await expect(room).toBeHidden()
  await expect(page.getByRole("list", { name: "Rooms" })).toContainText(
    "Lab · 30 seats"
  )

  await page.getByRole("button", { name: "Add period" }).click()
  const period = page.getByRole("dialog", { name: "Add period" })
  await period.getByLabel("Name").fill("1st period")
  await period.getByLabel("Starts (optional)").fill("08:00")
  await period.getByLabel("Ends (optional)").fill("08:45")
  await period.getByRole("button", { name: "Add" }).click()
  await expect(period).toBeHidden()
  await expect(page.getByRole("list", { name: "Periods" })).toContainText(
    "08:00–08:45"
  )
  await expectAccessible(page)

  // A fee structure for the shift keeps it.
  const shiftId = (await bff<{ id: string }[]>(page, "/shifts"))[0].id
  const head = await bff<{ id: string }>(page, "/fee-heads", {
    method: "POST",
    body: { name: "Tuition", frequency: "monthly" },
  })
  await bff(page, "/fee-structures", {
    method: "POST",
    body: {
      name: "Class 6 morning",
      academicYearId: seeded.yearId,
      classId: seeded.classes["Class 6"],
      shiftId,
      items: [{ feeHeadId: head.id, amount: 100_000 }],
    },
  })
  await page.getByRole("button", { name: "Actions for Morning" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  const confirm = page.getByRole("alertdialog")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(
    confirm.getByText(/Fee structures are set for this shift/)
  ).toBeVisible()
  await confirm.getByRole("button", { name: "Cancel" }).click()

  // A room nobody depends on goes.
  await page.getByRole("button", { name: "Actions for Lab 1" }).click()
  await page.getByRole("menuitem", { name: "Delete" }).click()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete" })
    .click()
  await expect(page.getByText("No rooms yet.")).toBeVisible()
})
