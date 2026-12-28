import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fail, mockApi, ok, renderApp } from "~/test/api"

import { FeeReports, sumDues } from "./fee-reports"

afterEach(() => vi.unstubAllGlobals())

const buckets = (over: Partial<Record<string, number>> = {}) => ({
  current: 0,
  "0-30": 0,
  "31-60": 0,
  "61-90": 0,
  "90+": 0,
  ...over,
})

const STUDENTS = [
  {
    studentId: "s1",
    admissionNumber: "STU-0001",
    name: "Rahim Uddin",
    rollNo: "3",
    classId: "c1",
    className: "Class 6",
    sectionId: "sec1",
    sectionName: "A",
    outstanding: 300_000,
    overdue: 200_000,
    oldestDueDate: "2026-10-10",
    buckets: buckets({ current: 100_000, "61-90": 200_000 }),
  },
  {
    studentId: "s2",
    admissionNumber: "STU-0002",
    name: "Karim Ali",
    rollNo: null,
    classId: "c1",
    className: "Class 6",
    sectionId: "sec1",
    sectionName: "A",
    outstanding: 50_000,
    overdue: 50_000,
    oldestDueDate: "2026-12-10",
    buckets: buckets({ "0-30": 50_000 }),
  },
]

describe("sumDues", () => {
  it("adds each student's dues by bucket", () => {
    expect(sumDues(STUDENTS)).toEqual({
      outstanding: 350_000,
      buckets: buckets({
        current: 100_000,
        "0-30": 50_000,
        "61-90": 200_000,
      }),
    })
  })
})

describe("FeeReports", () => {
  it("lists who owes by age of the dues, and narrows to defaulters", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/fees/dues")
        return ok({
          asOf: "2026-12-28",
          students: STUDENTS,
          totals: { students: 2, outstanding: 350_000, buckets: buckets() },
        })
      if (path === "/api/fees/reports/defaulters")
        return ok({
          asOf: "2026-12-28",
          minDays: 30,
          minAmount: 1,
          students: [STUDENTS[0]],
        })
      return undefined
    })
    renderApp(<FeeReports />, "?asOf=2026-12-28")

    const table = await screen.findByRole("table", { name: "Due list" })
    const rows = within(table).getAllByRole("row")
    expect(rows).toHaveLength(4)
    expect(rows[1].textContent).toContain("Class 6 A · Roll 3")
    expect(rows[1].textContent).toContain("৳3,000.00")
    expect(
      within(rows[1]).getByRole("link", { name: /Rahim Uddin/ })
    ).toHaveProperty(
      "href",
      expect.stringContaining("/app/students/s1?tab=fees")
    )
    expect(rows[3].textContent).toContain("Total")
    expect(rows[3].textContent).toContain("৳3,500.00")
    expect(screen.getByText("2 students owe on 28 Dec 2026.")).toBeTruthy()

    fireEvent.change(screen.getByLabelText("Overdue at least (days)"), {
      target: { value: "30" },
    })
    const defaulters = await screen.findByRole("table", {
      name: "Fee defaulters",
    })
    expect(within(defaulters).getAllByRole("row")).toHaveLength(3)
    expect(
      screen.getByText("1 student is 30+ days overdue on 28 Dec 2026.")
    ).toBeTruthy()
    const call = api.calls.find(
      (c) => c.path === "/api/fees/reports/defaulters"
    )!
    expect(call.query.get("minDays")).toBe("30")
    expect(call.query.get("asOf")).toBe("2026-12-28")
  })

  it("compares demand with collection per month and refuses a backwards range", async () => {
    const period = {
      billed: 1_000_000,
      discounts: 100_000,
      adjusted: 0,
      demand: 900_000,
      collected: 450_000,
      outstanding: 450_000,
    }
    const api = mockApi(({ path }) =>
      path === "/api/fees/reports/collection-vs-demand"
        ? ok({ periods: [{ period: "2026-11", ...period }], totals: period })
        : undefined
    )
    renderApp(
      <FeeReports />,
      "?report=demand&fromMonth=2026-10&toMonth=2026-12&class=c1"
    )

    const table = await screen.findByRole("table", {
      name: "Collection vs demand",
    })
    const rows = within(table).getAllByRole("row")
    expect(rows[1].textContent).toContain("৳9,000.00")
    expect(rows[1].textContent).toContain("50%")
    const call = api.calls.find(
      (c) => c.path === "/api/fees/reports/collection-vs-demand"
    )!
    expect(Object.fromEntries(call.query)).toEqual({
      from: "2026-10",
      to: "2026-12",
      classId: "c1",
    })

    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-09" },
    })
    expect(
      await screen.findByText("The end must be on or after the start.")
    ).toBeTruthy()
  })

  it("shows each collector's day with cancelled receipts left out of the total", async () => {
    mockApi(({ path }) =>
      path === "/api/fees/reports/daily-collection"
        ? ok({
            date: "2026-12-28",
            total: 150_000,
            collectors: [
              {
                receivedBy: "u1",
                receivedByName: "Nasrin Akter",
                count: 2,
                total: 150_000,
                byChannel: { cash: 100_000, card: 50_000 },
                cancelled: 20_000,
                receipts: [
                  {
                    paymentId: "p1",
                    number: "RCT-0001",
                    status: "valid",
                    amount: 100_000,
                    channel: "cash",
                    studentId: "s1",
                    payer: "Rahim Uddin",
                    receivedAt: "2026-12-28T04:00:00.000Z",
                  },
                  {
                    paymentId: "p2",
                    number: "RCT-0002",
                    status: "cancelled",
                    amount: 20_000,
                    channel: "cash",
                    studentId: "s2",
                    payer: "Karim Ali",
                    receivedAt: "2026-12-28T05:00:00.000Z",
                  },
                  {
                    paymentId: "p3",
                    number: "RCT-0003",
                    status: "valid",
                    amount: 50_000,
                    channel: "card",
                    studentId: "s2",
                    payer: "Karim Ali",
                    receivedAt: "2026-12-28T06:00:00.000Z",
                  },
                ],
              },
            ],
          })
        : undefined
    )
    renderApp(<FeeReports />, "?report=daily&date=2026-12-28")

    const collector = await screen.findByRole("region", {
      name: "Nasrin Akter",
    })
    expect(collector.textContent).toContain("2 receipts, ৳1,500.00")
    expect(collector.textContent).toContain("৳200.00 cancelled, not counted")
    const methods = within(collector).getByRole("list", {
      name: "By payment method",
    })
    expect(methods.textContent).toContain("Cash ৳1,000.00")
    expect(methods.textContent).toContain("Card ৳500.00")
    const table = within(collector).getByRole("table", {
      name: "Receipts issued by Nasrin Akter",
    })
    const cancelled = within(table).getAllByRole("row")[2]
    expect(cancelled.textContent).toContain("Cancelled")
    expect(
      within(cancelled).getByRole("link", { name: "RCT-0002" })
    ).toHaveProperty(
      "href",
      expect.stringContaining("/app/fees/payments?payment=p2")
    )
    const footer = within(table).getAllByRole("row").at(-1)!
    expect(footer.textContent).toContain("৳1,500.00")
  })

  it("names late fines and deleted discount types", async () => {
    const api = mockApi(({ path }) => {
      if (path === "/api/fees/reports/head-wise")
        return ok({
          from: "2026-12-01",
          to: "2026-12-28",
          total: 400_000,
          heads: [
            { feeHeadId: "h1", head: "Tuition", kind: "fee", amount: 300_000 },
            { feeHeadId: null, head: null, kind: "fine", amount: 100_000 },
          ],
        })
      if (path === "/api/fees/reports/discounts")
        return ok({
          from: "2026-01",
          to: "2026-12",
          total: 30_000,
          types: [{ discountTypeId: "d1", name: "", lines: 3, amount: 30_000 }],
        })
      return undefined
    })
    renderApp(<FeeReports />, "?report=heads&from=2026-12-01&to=2026-12-28")

    const heads = await screen.findByRole("table", { name: "By fee head" })
    const rows = within(heads).getAllByRole("row")
    expect(rows[1].textContent).toContain("Tuition৳3,000.0075%")
    expect(rows[2].textContent).toContain("Late fines৳1,000.0025%")

    fireEvent.click(screen.getByRole("tab", { name: "Discounts" }))
    const discounts = await screen.findByRole("table", { name: "Discounts" })
    expect(within(discounts).getAllByRole("row")[1].textContent).toContain(
      "Deleted discount type3৳300.00"
    )
    await waitFor(() =>
      expect(
        api.calls.some((c) => c.path === "/api/fees/reports/discounts")
      ).toBe(true)
    )
  })

  it("says when a report needs school-wide access", async () => {
    mockApi(({ path }) =>
      path === "/api/fees/reports/head-wise"
        ? fail(403, "SCHOOL_WIDE_ONLY")
        : undefined
    )
    renderApp(<FeeReports />, "?report=heads")
    expect((await screen.findByRole("alert")).textContent).toBeTruthy()
  })
})
