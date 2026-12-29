import type { MarkSheetListItemDto } from "~/api/generated/model"

/** Who works with mark sheets: teachers enter, others check and approve. */
export const REVIEW_KEYS = [
  "results:verify",
  "results:approve",
  "results:reopen",
] as const
export const SHEET_KEYS = ["results:enter", ...REVIEW_KEYS] as const

export const boardHref = (examId: string) =>
  `/app/exams/marks?exam=${encodeURIComponent(examId)}`
export const sheetHref = (examId: string, sheetId: string) =>
  `${boardHref(examId)}&sheet=${encodeURIComponent(sheetId)}`

/** A sheet's status, with drafts split by whether marks are in yet. */
export const STAGES = [
  "notStarted",
  "draft",
  "submitted",
  "verified",
  "approved",
  "published",
] as const
export type Stage = (typeof STAGES)[number]

export const stageOf = (
  sheet: Pick<MarkSheetListItemDto, "status" | "started">
): Stage =>
  sheet.status === "draft" && !sheet.started ? "notStarted" : sheet.status

/** Approved, published included: nothing more to do before results. */
export const isDone = (sheet: Pick<MarkSheetListItemDto, "status">) =>
  sheet.status === "approved" || sheet.status === "published"
