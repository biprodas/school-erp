"use client"

import { useTranslations } from "next-intl"

import type {
  FailedResultDto,
  ResultSubjectRowDto,
  ResultViewDto,
  SubjectAnalysisDto,
} from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { cn } from "~/lib/utils"

import { isFail, type subjectColumns } from "../results"

type Row = Omit<ResultViewDto, "canRemark">

interface Common {
  /** Position in the section when one is chosen, else in the class. */
  place: (row: Row) => number | null
  /** The grading system gives a GPA; else the percentage shows. */
  gpa: boolean
  showSection: boolean
  onOpen: (id: string) => void
}

export function usePlaces() {
  const f = useSchoolFormat()
  return (n: number | null) => (n === null ? "–" : f.plain(n))
}

/** GPA with two decimals, or the percentage. */
export function useScore(gpa: boolean) {
  const f = useSchoolFormat()
  return (row: Pick<Row, "gpa" | "percentage">) =>
    gpa
      ? row.gpa === null
        ? "–"
        : f.fixed(row.gpa)
      : f.percent(row.percentage)
}

/** The student, opening their whole result. Stays in view when scrolling. */
function StudentCell({ row, onOpen }: { row: Row; onOpen: Common["onOpen"] }) {
  const t = useTranslations("exams.results")
  return (
    <TableCell className="sticky left-0 z-1 max-w-36 min-w-28 bg-background whitespace-normal sm:max-w-none">
      <button
        type="button"
        className="flex flex-col rounded-sm text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
        onClick={() => onOpen(row.id)}
      >
        <span className="font-medium">{row.name}</span>
        <span className="text-sm text-muted-foreground">
          {row.rollNo ? t("roll", { roll: row.rollNo }) : row.admissionNumber}
        </span>
      </button>
    </TableCell>
  )
}

const StudentHead = ({ children }: { children: string }) => (
  <TableHead className="sticky left-0 z-1 bg-background">{children}</TableHead>
)

/** Marks and grade, or absent/exempt; a failed subject is said, not only red. */
function SubjectCell({ subject }: { subject?: ResultSubjectRowDto }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  if (!subject)
    return <TableCell className="text-muted-foreground">–</TableCell>
  if (subject.exempt) {
    return (
      <TableCell className="text-muted-foreground">{t("exempt")}</TableCell>
    )
  }
  const failed = isFail(subject)
  return (
    <TableCell
      className={cn("whitespace-nowrap", failed && "text-destructive")}
    >
      <span className="tabular-nums">
        {subject.absent ? t("absent") : f.number(subject.marks)}
      </span>
      {subject.grade && <span className="pl-1.5">{subject.grade}</span>}
      {failed && <span className="sr-only"> {t("failedMark")}</span>}
    </TableCell>
  )
}

const Outcome = ({ passed }: { passed: boolean }) => {
  const t = useTranslations("exams.results")
  return (
    <Badge variant={passed ? "secondary" : "destructive"}>
      {t(passed ? "pass" : "fail")}
    </Badge>
  )
}

/** Every student with every subject, in merit order. */
export function TabulationTable({
  rows,
  subjects,
  place,
  gpa,
  showSection,
  onOpen,
}: Common & {
  rows: ResultViewDto[]
  subjects: ReturnType<typeof subjectColumns>
}) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const position = usePlaces()
  const score = useScore(gpa)
  return (
    <Table>
      <TableCaption className="sr-only">{t("views.tabulation")}</TableCaption>
      <TableHeader>
        <TableRow>
          <StudentHead>{t("student")}</StudentHead>
          <TableHead className="text-right">{t("position")}</TableHead>
          {showSection && <TableHead>{t("section")}</TableHead>}
          {subjects.map((s) => (
            <TableHead key={s.id}>{s.name}</TableHead>
          ))}
          <TableHead className="text-right">{t("total")}</TableHead>
          <TableHead className="text-right">
            {t(gpa ? "gpa" : "percentage")}
          </TableHead>
          <TableHead>{t("grade")}</TableHead>
          <TableHead>{t("outcome")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <StudentCell row={row} onOpen={onOpen} />
            <TableCell className="text-right tabular-nums">
              {position(place(row))}
            </TableCell>
            {showSection && <TableCell>{row.sectionName}</TableCell>}
            {subjects.map((s) => (
              <SubjectCell
                key={s.id}
                subject={row.subjects.find((x) => x.classSubjectId === s.id)}
              />
            ))}
            <TableCell className="text-right tabular-nums">
              {f.number(row.total)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {score(row)}
            </TableCell>
            <TableCell>{row.grade}</TableCell>
            <TableCell>
              <Outcome passed={row.passed} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Positions with total and GPA only. */
export function MeritTable({
  rows,
  place,
  gpa,
  showSection,
  onOpen,
}: Common & { rows: ResultViewDto[] }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const position = usePlaces()
  const score = useScore(gpa)
  return (
    <Table>
      <TableCaption className="sr-only">{t("views.merit")}</TableCaption>
      <TableHeader>
        <TableRow>
          <StudentHead>{t("student")}</StudentHead>
          <TableHead className="text-right">{t("position")}</TableHead>
          {showSection && <TableHead>{t("section")}</TableHead>}
          <TableHead className="text-right">{t("total")}</TableHead>
          <TableHead className="text-right">
            {t(gpa ? "gpa" : "percentage")}
          </TableHead>
          <TableHead>{t("grade")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <StudentCell row={row} onOpen={onOpen} />
            <TableCell className="text-right tabular-nums">
              {position(place(row))}
            </TableCell>
            {showSection && <TableCell>{row.sectionName}</TableCell>}
            <TableCell className="text-right tabular-nums">
              {t("outOf", {
                marks: f.number(row.total),
                full: f.number(row.fullMarks),
              })}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {score(row)}
            </TableCell>
            <TableCell>{row.grade}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export function FailedTable({
  rows,
  showSection,
  onOpen,
}: Common & { rows: FailedResultDto[] }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  return (
    <Table>
      <TableCaption className="sr-only">{t("views.failed")}</TableCaption>
      <TableHeader>
        <TableRow>
          <StudentHead>{t("student")}</StudentHead>
          {showSection && <TableHead>{t("section")}</TableHead>}
          <TableHead>{t("failedSubjects")}</TableHead>
          <TableHead className="text-right">{t("total")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <StudentCell row={row} onOpen={onOpen} />
            {showSection && <TableCell>{row.sectionName}</TableCell>}
            <TableCell className="min-w-40 whitespace-normal">
              {row.failedSubjects.join(", ") || "–"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {f.number(row.total)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** How each subject went, with how many got each grade. */
export function AnalysisTable({
  subjects,
  grades,
}: {
  subjects: SubjectAnalysisDto[]
  /** Best first. */
  grades: string[]
}) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const number = (n: number | null) => (n === null ? "–" : f.number(n))
  const columns = ["sat", "absentees", "passed", "failed"] as const
  const marks = ["average", "highest", "lowest"] as const
  return (
    <Table>
      <TableCaption className="sr-only">{t("views.analysis")}</TableCaption>
      <TableHeader>
        <TableRow>
          <StudentHead>{t("subject")}</StudentHead>
          {columns.map((c) => (
            <TableHead key={c} className="text-right">
              {t(`analysis.${c}`)}
            </TableHead>
          ))}
          <TableHead className="text-right">{t("analysis.passRate")}</TableHead>
          {marks.map((c) => (
            <TableHead key={c} className="text-right">
              {t(`analysis.${c}`)}
            </TableHead>
          ))}
          {grades.map((grade) => (
            <TableHead key={grade} className="text-right">
              {grade}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody className="[&_td]:tabular-nums [&_td:not(:first-child)]:text-right">
        {subjects.map((s) => (
          <TableRow key={s.classSubjectId}>
            <TableCell className="sticky left-0 z-1 bg-background font-medium">
              {s.subjectName}
            </TableCell>
            <TableCell>{number(s.sat)}</TableCell>
            <TableCell>{number(s.absent)}</TableCell>
            <TableCell>{number(s.passed)}</TableCell>
            <TableCell>{number(s.failed)}</TableCell>
            <TableCell>
              {s.passRate === null ? "–" : f.percent(s.passRate)}
            </TableCell>
            {marks.map((c) => (
              <TableCell key={c}>{number(s[c])}</TableCell>
            ))}
            {grades.map((grade) => (
              <TableCell key={grade}>{number(s.grades[grade] ?? 0)}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
