/**
 * Feature areas a plan can unlock (`PLAN_MODULES` of the backend, checked
 * by a test), each named under `admin.modules`.
 */
export const PLAN_MODULES = [
  "sis",
  "attendance",
  "notices",
  "results",
  "fees",
  "report_cards",
  "portal",
  "sms",
  "hr",
  "timetable",
  "lms",
  "library",
  "custom_roles",
  "custom_domain",
  "transport",
  "hostel",
  "inventory",
  "multi_branch",
  "analytics",
  "api",
  "ai",
] as const

export type PlanModule = (typeof PLAN_MODULES)[number]

export const isPlanModule = (key: string): key is PlanModule =>
  (PLAN_MODULES as readonly string[]).includes(key)

/** A plan's limits, in the order they are shown (`PLAN_LIMIT_KEYS`). */
export const LIMIT_KEYS = ["students", "storageMb", "users", "admins"] as const
export type LimitKey = (typeof LIMIT_KEYS)[number]
