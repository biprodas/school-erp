import { expect, it } from "vitest"

import { notificationLink } from "./notification-link"

it("opens notices, staff pages and portal pages in the staff app", () => {
  expect(notificationLink("/notices/0b7c-1", "staff")).toBe(
    "/app/notices?notice=0b7c-1"
  )
  expect(notificationLink("/app/fees", "staff")).toBe("/app/fees")
  expect(notificationLink("/app", "staff")).toBe("/app")
  expect(notificationLink("/student/fees?child=1", "staff")).toBe(
    "/student/fees?child=1"
  )
})

it("opens only portal pages in the portal", () => {
  expect(notificationLink("/student/results?child=1", "portal")).toBe(
    "/student/results?child=1"
  )
  expect(notificationLink("/notices/0b7c-1", "portal")).toBe(
    "/student/notices?notice=0b7c-1"
  )
  expect(notificationLink("/app/fees", "portal")).toBeNull()
})

it("opens nothing else", () => {
  for (const area of ["staff", "portal"] as const) {
    expect(notificationLink("/apps", area)).toBeNull()
    expect(notificationLink("/students", area)).toBeNull()
    expect(notificationLink("https://evil.test/app/x", area)).toBeNull()
    expect(notificationLink("//evil.test/student", area)).toBeNull()
    expect(notificationLink(null, area)).toBeNull()
  }
})
