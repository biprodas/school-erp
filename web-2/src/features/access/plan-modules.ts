/**
 * Feature areas a plan unlocks: `PLAN_MODULES` of the backend
 * (`backend/src/modules/plans/plans.catalog.ts`, checked by a test).
 * `GET /auth/me` lists the school's in `plan.modules`.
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
