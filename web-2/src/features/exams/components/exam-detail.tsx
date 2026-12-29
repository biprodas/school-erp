"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LockIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { Class, ExamSubjectViewDto } from "~/api/generated/model"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  examOpen,
  examRemoveSubject,
  useExamFindOne,
  useExamSubjects,
} from "~/api/generated/tenant-exams"
import { useGradingSystemFindAll } from "~/api/generated/tenant-grading"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { StatusBadge } from "~/components/status-badge"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRecordCrumb } from "~/features/shell/record-crumb"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { SHEET_KEYS } from "../sheets"
import { useExamDates } from "../use-exam-dates"
import { AddSubjectsSheet } from "./add-subjects-sheet"
import { ExamSheet } from "./exam-sheet"
import { ExamSubjectSheet } from "./exam-subject-sheet"
import { SheetProgress } from "./sheet-progress"

const nameOf = (subject: ExamSubjectViewDto | null) =>
  subject?.classSubject?.subject?.name ?? "–"

/**
 * `/app/exams/<id>` (PRD 6.9, workflow 7.4 step 1): the classes that sit
 * the exam and their subjects, copied from the curriculum with this
 * exam's own marks, until marks are entered; and opening it for marks,
 * which makes a mark sheet per subject and section.
 */
export function ExamDetail({ id }: { id: string }) {
  const t = useTranslations("exams.detail")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const examDates = useExamDates()
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const mayEdit = allows(permissions, { permission: "exams:update" })

  const query = useExamFindOne(id, { query: { retry: false } })
  const exam = query.data
  useRecordCrumb(exam?.name)
  const subjects = useExamSubjects(id, undefined, {
    query: { enabled: !!exam },
  })
  const classes = useClassFindAll({ limit: 100 })

  // Without one, the exam opens but its mark sheets can't be read.
  const grading = useGradingSystemFindAll({
    query: {
      enabled: allows(permissions, { permission: "grading_systems:read" }),
    },
  })

  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState<{
    open: boolean
    schoolClass: Class | null
  }>({ open: false, schoolClass: null })
  const [marks, setMarks] = useState<{
    open: boolean
    subject: ExamSubjectViewDto | null
  }>({ open: false, subject: null })
  const [removing, setRemoving] = useState<ExamSubjectViewDto | null>(null)
  // What the dialog asks is fixed when it opens: the exam's status changes
  // under it while it closes.
  const [opening, setOpening] = useState({ open: false, again: false })

  const refresh = () => invalidateApi(queryClient, "/api/exams")
  const remove = useMutation({
    mutationFn: (subject: ExamSubjectViewDto) =>
      examRemoveSubject(id, subject.id),
    onSuccess: async () => {
      await refresh()
      toast.add({ title: t("subjectRemoved"), type: "success", timeout: 4000 })
      setRemoving(null)
    },
  })
  const open = useMutation({
    mutationFn: () => examOpen(id),
    onSuccess: async () => {
      await refresh()
      toast.add({
        title: opening.again ? t("sheetsAdded") : t("opened"),
        type: "success",
        timeout: 4000,
      })
      setOpening((s) => ({ ...s, open: false }))
    },
  })

  if (isApiError(query.error) && query.error.status === 403) {
    return <NoAccess />
  }
  if (
    isApiError(query.error) &&
    (query.error.status === 404 || query.error.status === 400)
  ) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("notFoundTitle")}</EmptyTitle>
          <EmptyDescription>{t("notFoundDescription")}</EmptyDescription>
        </EmptyHeader>
        <Link
          href="/app/exams"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToExams")}
        </Link>
      </Empty>
    )
  }
  if (query.error || subjects.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(query.error ?? subjects.error))}</p>
        <Button
          variant="outline"
          onClick={() =>
            void (query.error ? query.refetch() : subjects.refetch())
          }
        >
          {t("retry")}
        </Button>
      </div>
    )
  }
  if (!exam || !subjects.data) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-20" />
        <Skeleton className="h-60" />
      </div>
    )
  }

  const isOpen = exam.status === "open"
  const schoolClasses = classes.data?.items ?? []
  const order = new Map(schoolClasses.map((c, index) => [c.id, index]))
  const groups = [...new Set(subjects.data.map((s) => s.classId))]
    .sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999))
    .map((classId) => ({
      classId,
      schoolClass: schoolClasses.find((c) => c.id === classId) ?? null,
      items: subjects.data.filter((s) => s.classId === classId),
    }))
  const classNameOf = (classId: string | undefined) =>
    schoolClasses.find((c) => c.id === classId)?.name ?? t("class")
  const details = [
    exam.academicYear?.name,
    exam.examType?.name,
    exam.term?.name,
    examDates(exam),
    t("weight", { weight: f.percent(exam.weight) }),
  ].filter(Boolean)

  const addClasses = mayEdit ? (
    <Button
      variant={groups.length ? "outline" : "default"}
      onClick={() => setAdding({ open: true, schoolClass: null })}
    >
      <PlusIcon data-icon="inline-start" />
      {t("addClasses")}
    </Button>
  ) : null

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {exam.name}
            <StatusBadge status={exam.status} />
          </h1>
          <p className="text-sm text-muted-foreground">{details.join(" · ")}</p>
        </div>
        {mayEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
            {groups.length > 0 && (
              <Button
                variant={isOpen ? "outline" : "default"}
                onClick={() => {
                  open.reset()
                  setOpening({ open: true, again: isOpen })
                }}
              >
                {isOpen ? t("addSheets") : t("openForMarks")}
              </Button>
            )}
          </div>
        )}
      </section>

      {grading.data?.length === 0 && (
        <Alert>
          <AlertTitle>{t("noGradingTitle")}</AlertTitle>
          <AlertDescription>
            <p>{t("noGradingDescription")}</p>
            <Link href="/app/exams/grading">{t("setUpGrading")}</Link>
          </AlertDescription>
        </Alert>
      )}

      {isOpen && allows(permissions, { permission: SHEET_KEYS }) && (
        <SheetProgress examId={id} />
      )}

      {groups.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
          {addClasses && <EmptyContent>{addClasses}</EmptyContent>}
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="max-w-prose text-sm text-muted-foreground">
              {isOpen ? t("openHint") : t("draftHint")}
            </p>
            {addClasses}
          </div>
          {groups.map((group) => (
            <section
              key={group.classId}
              aria-labelledby={`class-${group.classId}`}
              className="flex flex-col gap-2 rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id={`class-${group.classId}`} className="font-medium">
                  {classNameOf(group.classId)}{" "}
                  <span className="font-normal text-muted-foreground">
                    {t("subjectCount", { count: group.items.length })}
                  </span>
                </h2>
                {mayEdit && group.schoolClass && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setAdding({ open: true, schoolClass: group.schoolClass })
                    }
                  >
                    <PlusIcon data-icon="inline-start" />
                    {t("addSubjects")}
                  </Button>
                )}
              </div>
              <ul
                className="divide-y"
                aria-label={t("subjectsOf", {
                  className: classNameOf(group.classId),
                })}
              >
                {group.items.map((subject) => (
                  <SubjectRow
                    key={subject.id}
                    subject={subject}
                    mayEdit={mayEdit}
                    onEdit={() => setMarks({ open: true, subject })}
                    onRemove={() => {
                      remove.reset()
                      setRemoving(subject)
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {mayEdit && exam.academicYear && (
        <ExamSheet
          open={editing}
          onOpenChange={setEditing}
          session={exam.academicYear}
          exam={exam}
        />
      )}
      <AddSubjectsSheet
        open={adding.open}
        onOpenChange={(next) => setAdding((s) => ({ ...s, open: next }))}
        exam={exam}
        subjects={subjects.data}
        classes={schoolClasses}
        schoolClass={adding.schoolClass}
      />
      <ExamSubjectSheet
        open={marks.open}
        onOpenChange={(next) => setMarks((s) => ({ ...s, open: next }))}
        examId={id}
        subject={marks.subject}
        className={classNameOf(marks.subject?.classId)}
      />
      <ConfirmDialog
        open={opening.open}
        onOpenChange={(next) => setOpening((s) => ({ ...s, open: next }))}
        destructive={false}
        title={
          opening.again
            ? t("addSheetsTitle")
            : t("openTitle", { name: exam.name })
        }
        description={
          opening.again ? t("addSheetsDescription") : t("openDescription")
        }
        confirmLabel={opening.again ? t("addSheets") : t("openForMarks")}
        pending={open.isPending}
        error={open.error ? ta(apiErrorMessage(open.error)) : null}
        onConfirm={() => open.mutate()}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null)
        }}
        title={t("removeTitle", { subject: nameOf(removing) })}
        description={t("removeDescription", {
          className: classNameOf(removing?.classId),
          exam: exam.name,
        })}
        confirmLabel={t("remove")}
        pending={remove.isPending}
        error={
          remove.error
            ? isApiError(remove.error) && remove.error.code === "MARKS_EXIST"
              ? t("marksExist")
              : ta(apiErrorMessage(remove.error))
            : null
        }
        onConfirm={() => {
          if (removing) remove.mutate(removing)
        }}
      />
    </div>
  )
}

/** One subject: its parts, full and pass marks; locked once it has marks. */
function SubjectRow({
  subject,
  mayEdit,
  onEdit,
  onRemove,
}: {
  subject: ExamSubjectViewDto
  mayEdit: boolean
  onEdit: () => void
  onRemove: () => void
}) {
  const t = useTranslations("exams.detail")
  const tc = useTranslations("academics.curriculum")
  const f = useSchoolFormat()
  const type = subject.classSubject?.subjectType

  return (
    <li className="flex items-center gap-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{nameOf(subject)}</span>
          {type && type !== "compulsory" && (
            <Badge variant="outline">{tc(`types.${type}`)}</Badge>
          )}
          {subject.hasMarks && (
            <Badge variant="secondary">
              <LockIcon />
              {t("marksEntered")}
            </Badge>
          )}
        </span>
        <span className="text-sm text-muted-foreground">
          {(subject.components ?? [])
            .map((c) => {
              const part = tc(`components.${c.component as "cq"}`)
              const full = f.number(c.fullMarks)
              return c.passMarks === null
                ? t("part", { part, full })
                : t("partWithPass", {
                    part,
                    full,
                    pass: f.number(c.passMarks),
                  })
            })
            .join(" · ")}
        </span>
      </div>
      <span className="flex shrink-0 flex-col items-end text-sm tabular-nums">
        <span>{tc("fullOf", { n: f.number(subject.fullMarks) })}</span>
        <span className="text-muted-foreground">
          {subject.passMarks === null
            ? t("passByScale")
            : tc("passOf", { n: f.number(subject.passMarks) })}
        </span>
      </span>
      {mayEdit && !subject.hasMarks && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("actionsFor", { name: nameOf(subject) })}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>
              {t("editMarks")}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              {t("remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}
