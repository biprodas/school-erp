import type {
  ResultDefinitionStatusDto,
  ResultDefinitionViewDto,
  ResultRowDto,
  ResultSubjectRowDto,
} from "~/api/generated/model"

/** The four result sheets, named as the backend exports them. */
export const VIEWS = ["tabulation", "merit", "failed", "analysis"] as const
export type ResultsView = (typeof VIEWS)[number]

/** A result's page, on one of its sheets (the tabulation sheet if unset). */
export const resultHref = (
  sessionId: string | null,
  id: string,
  view?: ResultsView | null
) => {
  const params = new URLSearchParams({
    ...(sessionId && { session: sessionId }),
    result: id,
    ...(view && { view }),
  })
  return `/app/exams/results?${params.toString()}`
}

export const reportCardsHref = (sessionId: string, id: string) =>
  `/app/exams/report-cards?${new URLSearchParams({ session: sessionId, result: id })}`

/**
 * Where a result stands: its marks aren't all approved ("waiting", or
 * "changed" when it was published before), approved but not worked out
 * ("pending"), "ready" to publish, or "published".
 */
export type Phase = "waiting" | "changed" | "pending" | "ready" | "published"

export function phaseOf(status: ResultDefinitionStatusDto): Phase {
  if (!status.allApproved) return status.published ? "changed" : "waiting"
  if (!status.current) return "pending"
  return status.published ? "published" : "ready"
}

type Row = Pick<ResultRowDto, "subjects">

/** Every subject the students sit, in order, the 4th ones last. */
export function subjectColumns(rows: Row[]) {
  const columns = new Map<string, { name: string; fourthOnly: boolean }>()
  for (const { subjects } of rows) {
    for (const s of subjects) {
      const known = columns.get(s.classSubjectId)
      if (!known) {
        columns.set(s.classSubjectId, {
          name: s.subjectName,
          fourthOnly: s.isFourth,
        })
      } else if (!s.isFourth) known.fourthOnly = false
    }
  }
  return [...columns]
    .map(([id, column]) => ({ id, ...column }))
    .sort(
      (a, b) =>
        Number(a.fourthOnly) - Number(b.fourthOnly) ||
        a.name.localeCompare(b.name)
    )
}

/** Grades from best to worst, by the point each carries. */
export function gradeOrder(rows: Row[]) {
  const points = new Map<string, number>()
  for (const { subjects } of rows) {
    for (const { grade, point } of subjects) {
      if (grade) points.set(grade, Math.max(points.get(grade) ?? 0, point ?? 0))
    }
  }
  return [...points.keys()].sort(
    (a, b) => points.get(b)! - points.get(a)! || a.localeCompare(b)
  )
}

/** A subject's mark counts against the student. */
export const isFail = (s: ResultSubjectRowDto) => !s.passed && !s.exempt

export const summaryOf = (rows: Pick<ResultRowDto, "passed">[]) => {
  const passed = rows.filter((r) => r.passed).length
  return {
    students: rows.length,
    passed,
    failed: rows.length - passed,
    passRate: rows.length ? Math.round((passed / rows.length) * 1000) / 10 : 0,
  }
}

/** Classes in their order, each one's combined results after its exams. */
export function byClass(definitions: ResultDefinitionViewDto[]) {
  const classes = new Map<
    string,
    { id: string; name: string; level: number; items: typeof definitions }
  >()
  for (const d of definitions) {
    const entry = classes.get(d.classId) ?? {
      id: d.classId,
      name: d.schoolClass?.name ?? "–",
      level: d.schoolClass?.level ?? 0,
      items: [],
    }
    entry.items.push(d)
    classes.set(d.classId, entry)
  }
  return [...classes.values()]
    .map((c) => ({
      ...c,
      items: [
        ...c.items.filter((d) => d.examId),
        ...c.items.filter((d) => !d.examId),
      ],
    }))
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
}
