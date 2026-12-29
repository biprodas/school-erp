import { describe, expect, it } from "vitest"

import { gradeOrder, phaseOf, subjectColumns, summaryOf } from "./results"

const status = {
  sheets: 2,
  approved: 2,
  allApproved: true,
  current: true,
  published: false,
}
const subject = (id: string, over: object = {}) => ({
  classSubjectId: id,
  subjectName: id,
  subjectCode: null,
  marks: 80,
  fullMarks: 100,
  grade: "A+" as string | null,
  point: 5 as number | null,
  passed: true,
  absent: false,
  exempt: false,
  isFourth: false,
  grace: 0,
  parts: "",
  components: [],
  ...over,
})

describe("phaseOf", () => {
  it.each([
    [{ allApproved: false, current: false }, "waiting"],
    [{ allApproved: false, current: false, published: true }, "changed"],
    [{ current: false }, "pending"],
    [{ current: false, published: true }, "pending"],
    [{}, "ready"],
    [{ published: true }, "published"],
  ])("%o is %s", (over, phase) => {
    expect(phaseOf({ ...status, ...over })).toBe(phase)
  })
})

describe("result sheets", () => {
  it("lists every subject anyone sits, only-4th subjects last", () => {
    const rows = [
      {
        subjects: [
          subject("Physics"),
          subject("Agriculture", { isFourth: true }),
          subject("Biology", { isFourth: true }),
        ],
      },
      // Biology is compulsory for this student.
      { subjects: [subject("Bangla"), subject("Biology")] },
    ]
    expect(subjectColumns(rows).map((c) => c.id)).toEqual([
      "Bangla",
      "Biology",
      "Physics",
      "Agriculture",
    ])
  })

  it("orders grades by their point and leaves out exempt subjects", () => {
    const rows = [
      {
        subjects: [
          subject("a", { grade: "F", point: 0 }),
          subject("b", { grade: "A-", point: 3.5 }),
          subject("c", { grade: "A", point: 4 }),
          subject("d", { grade: null, point: null }),
          subject("e"),
        ],
      },
    ]
    expect(gradeOrder(rows)).toEqual(["A+", "A", "A-", "F"])
  })

  it("counts passes, with no rate problem on an empty list", () => {
    expect(
      summaryOf([{ passed: true }, { passed: true }, { passed: false }])
    ).toEqual({ students: 3, passed: 2, failed: 1, passRate: 66.7 })
    expect(summaryOf([]).passRate).toBe(0)
  })
})
