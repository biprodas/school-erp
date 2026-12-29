import type { Page } from "@playwright/test"

import { bff, seedSchool } from "./school"

/**
 * Class 9 with two students, Bangla (written 100) and Physics (CQ 70, MCQ
 * 30), grading, and "Half-yearly exam" open for marks.
 */
export async function openExam(page: Page) {
  const seeded = await seedSchool(page, [
    [
      "Class 9",
      9,
      [
        ["Nusrat", "Jahan"],
        ["Rafi", "Islam"],
      ],
    ],
  ])
  const classId = seeded.classes["Class 9"]
  const post = <T = { id: string }>(path: string, body: object) =>
    bff<T>(page, path, { method: "POST", body })
  await post("/grading-systems/templates/bd-gpa-5", {})
  const classSubjects: Record<string, string> = {}
  for (const [name, components] of [
    ["Bangla", [{ component: "written", fullMarks: 100 }]],
    [
      "Physics",
      [
        { component: "cq", fullMarks: 70, passMarks: 23 },
        { component: "mcq", fullMarks: 30, passMarks: 10 },
      ],
    ],
  ] as const) {
    const { id: subjectId } = await post("/subjects", { name })
    const { id } = await post("/class-subjects", {
      classId,
      academicYearId: seeded.yearId,
      subjectId,
      components,
    })
    classSubjects[name] = id
  }
  const { id: examId } = await post("/exams", {
    academicYearId: seeded.yearId,
    name: "Half-yearly exam",
  })
  await post(`/exams/${examId}/subjects`, { classIds: [classId] })
  await post(`/exams/${examId}/open`, {})
  return { seeded, classSubjects, examId }
}

/** Fills every sheet of an open exam and takes it to approved. */
export async function approveMarks(
  page: Page,
  examId: string,
  /** The mark of a student (by place in the grid) in a component. */
  mark: (student: number, component: string) => number
) {
  const post = (path: string, body: object) =>
    bff(page, path, { method: "POST", body })
  const sheets = await bff<{ id: string }[]>(
    page,
    `/exams/${examId}/mark-sheets`
  )
  for (const { id } of sheets) {
    const grid = await bff<{
      students: { enrollmentId: string }[]
      subject: { components: { id: string; component: string }[] }
    }>(page, `/mark-sheets/${id}/marks`)
    await bff(page, `/mark-sheets/${id}/marks`, {
      method: "PUT",
      body: {
        entries: grid.students.flatMap((s, i) =>
          grid.subject.components.map((c) => ({
            enrollmentId: s.enrollmentId,
            componentId: c.id,
            value: mark(i, c.component),
          }))
        ),
      },
    })
    await post(`/mark-sheets/${id}/submit`, {})
  }
  await post("/mark-sheets/approve", { markSheetIds: sheets.map((s) => s.id) })
}
