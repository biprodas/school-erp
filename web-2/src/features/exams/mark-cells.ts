import type { MarkCellDto, MarkEntryDto } from "~/api/generated/model"
import { latinDigits } from "~/lib/money"

/**
 * What a mark cell can hold as text: a mark, `AB` (absent), `EX` (exempt)
 * or nothing. The same words as the Excel import (backend
 * `marks.importer.ts`), plus Bangla digits.
 */
export const ABSENT = "AB"
export const EXEMPT = "EX"
const ABSENT_WORDS = new Set(["a", "ab", "absent"])
const EXEMPT_WORDS = new Set(["ex", "exempt"])

export type ParsedCell =
  | { ok: true; cell: MarkCellDto }
  /** `range`: a number, but over the full marks. */
  | { ok: false; problem: "format" | "range" }

export function parseCell(text: string, fullMarks: number): ParsedCell {
  const plain = latinDigits(text).trim().toLowerCase()
  const cell = (over: Partial<MarkCellDto>): ParsedCell => ({
    ok: true,
    cell: { value: null, absent: false, exempt: false, ...over },
  })
  if (plain === "") return cell({})
  if (ABSENT_WORDS.has(plain)) return cell({ absent: true })
  if (EXEMPT_WORDS.has(plain)) return cell({ exempt: true })
  // "7." is a mark still being typed.
  if (!/^\d+(\.\d{0,2})?$/.test(plain)) return { ok: false, problem: "format" }
  const value = Number(plain)
  if (value > fullMarks) return { ok: false, problem: "range" }
  return cell({ value })
}

/** A saved cell as the text that would enter it. */
export function cellText(cell: MarkCellDto | undefined): string {
  if (!cell) return ""
  if (cell.absent) return ABSENT
  if (cell.exempt) return EXEMPT
  return cell.value === null ? "" : String(cell.value)
}

/** Text typed in a cell; `saved` once the server has it. */
export interface Draft {
  text: string
  saved: boolean
}
export type Drafts = Readonly<Record<string, Draft>>

export const cellKey = (enrollmentId: string, componentId: string) =>
  `${enrollmentId}:${componentId}`

export interface Parts {
  id: string
  fullMarks: number
}

/** The unsaved drafts: what can be sent, and how many can't. */
export function pendingEntries(drafts: Drafts, components: readonly Parts[]) {
  const entries: MarkEntryDto[] = []
  /** The text each entry was made from, to tell later typing apart. */
  const sent: Record<string, string> = {}
  let invalid = 0
  for (const [key, draft] of Object.entries(drafts)) {
    if (draft.saved) continue
    const [enrollmentId, componentId] = key.split(":")
    const component = components.find((c) => c.id === componentId)
    if (!component) continue
    const parsed = parseCell(draft.text, component.fullMarks)
    if (!parsed.ok) {
      invalid++
      continue
    }
    entries.push({ enrollmentId, componentId, ...parsed.cell })
    sent[key] = draft.text
  }
  return { entries, sent, invalid }
}

/**
 * After a save: drafts typed again since stay unsaved. A saved one goes
 * when the grid shows the same text; "a" stays until its cell is left, so
 * it doesn't turn into "AB" under someone still typing "ab".
 */
export function settleDrafts(
  drafts: Drafts,
  sent: Record<string, string>,
  shown: (key: string) => string
): Drafts {
  const next: Record<string, Draft> = {}
  for (const [key, draft] of Object.entries(drafts)) {
    if (sent[key] !== draft.text) next[key] = draft
    else if (shown(key) !== draft.text) next[key] = { ...draft, saved: true }
  }
  return next
}

/** A block copied from a spreadsheet, or null for plain text. */
export function pastedBlock(text: string): string[][] | null {
  const body = text.replace(/\r\n?/g, "\n").replace(/\n$/, "")
  if (!/[\t\n]/.test(body)) return null
  return body.split("\n").map((line) => line.split("\t").map((c) => c.trim()))
}
