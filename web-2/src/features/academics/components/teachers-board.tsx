"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState, type ReactNode } from "react"

import type { ClassTeacher, SubjectTeacher } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  classTeacherRemove,
  useClassTeacherFindAll,
} from "~/api/generated/tenant-class-teachers"
import { useClassSubjectFindAll } from "~/api/generated/tenant-class-subjects"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import { useSectionFindAll } from "~/api/generated/tenant-sections"
import {
  subjectTeacherRemove,
  useSubjectTeacherFindAll,
} from "~/api/generated/tenant-subject-teachers"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { AssignmentSheet, type AssignmentAction } from "./assignment-sheet"

const current = <T extends { effectiveTo: string | null }>(rows: T[]) =>
  rows.filter((row) => row.effectiveTo === null)

/**
 * `/dashboard/academics/teachers`: who teaches a section, as class
 * teacher and per subject (PRD 6.4). Assignments are effective-dated:
 * handing over ends one row and opens another, and ended rows are kept
 * as history. Session, class and section are in the URL.
 */
export function TeachersBoard() {
  const t = useTranslations("academics.teachers")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()

  const [sessionParam, setSession] = useQueryState("session", parseAsString)
  const [classParam, setClass] = useQueryState("class", parseAsString)
  const [sectionParam, setSection] = useQueryState("section", parseAsString)
  const currentYear = useAcademicYearFindCurrent({ query: { retry: false } })
  const yearId = sessionParam ?? currentYear.data?.id ?? null
  const classes = useClassFindAll({ limit: 100 })
  const classId = classParam ?? classes.data?.items[0]?.id ?? null
  const sections = useSectionFindAll(
    {
      academicYearId: yearId ?? undefined,
      classId: classId ?? undefined,
      limit: 100,
    },
    { query: { enabled: !!yearId && !!classId } }
  )
  const sectionId = sectionParam ?? sections.data?.items[0]?.id ?? null
  const section = sections.data?.items.find((s) => s.id === sectionId)
  const schoolClass = classes.data?.items.find((c) => c.id === classId)
  const sectionName = section
    ? t("sectionName", {
        className: schoolClass?.name ?? "",
        section: section.name,
      })
    : ""

  const classTeachers = useClassTeacherFindAll(
    { sectionId: sectionId ?? undefined, limit: 100 },
    { query: { enabled: !!sectionId } }
  )
  const subjectTeachers = useSubjectTeacherFindAll(
    { sectionId: sectionId ?? undefined, limit: 100 },
    { query: { enabled: !!sectionId } }
  )
  const curriculum = useClassSubjectFindAll(
    {
      classId: classId ?? undefined,
      academicYearId: yearId ?? undefined,
      limit: 100,
    },
    { query: { enabled: !!classId && !!yearId } }
  )

  const [action, setAction] = useState<AssignmentAction | null>(null)
  const [removing, setRemoving] = useState<{
    row: ClassTeacher | SubjectTeacher
    subject?: string
  } | null>(null)
  const remove = useMutation({
    mutationFn: ({ row }: { row: ClassTeacher | SubjectTeacher }) =>
      "isPrimary" in row
        ? classTeacherRemove(row.id)
        : subjectTeacherRemove(row.id),
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        "/api/class-teachers",
        "/api/subject-teachers"
      )
      toast.add({ title: t("removed"), type: "success", timeout: 4000 })
      setRemoving(null)
    },
  })

  if (isApiError(classTeachers.error) && classTeachers.error.status === 403) {
    return <NoAccess />
  }

  const pickers = (
    <div className="flex flex-wrap items-end gap-3">
      <SessionPicker
        className="w-full sm:w-48"
        label={t("session")}
        value={yearId}
        onChange={(id) => {
          void setSession(id)
          void setSection(null)
        }}
      />
      <ClassPicker
        className="w-full sm:w-48"
        label={t("class")}
        value={classId}
        onChange={(id) => {
          void setClass(id)
          void setSection(null)
        }}
      />
      <SectionPicker
        className="w-full sm:w-40"
        label={t("section")}
        academicYearId={yearId}
        classId={classId}
        value={sectionId}
        onChange={(id) => void setSection(id)}
      />
    </div>
  )

  if (sections.data && !sections.data.items.length) {
    return (
      <div className="flex flex-col gap-6">
        {pickers}
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("noSectionsTitle")}</EmptyTitle>
            <EmptyDescription>{t("noSectionsDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }

  const loading =
    !sectionId ||
    classTeachers.isPending ||
    subjectTeachers.isPending ||
    curriculum.isPending
  if (loading) {
    return (
      <div className="flex flex-col gap-6">
        {pickers}
        <div
          role="status"
          aria-label={t("loading")}
          className="flex flex-col gap-2"
        >
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      </div>
    )
  }

  const classRows = classTeachers.data?.items ?? []
  const subjectRows = subjectTeachers.data?.items ?? []
  const since = (row: { effectiveFrom: string }) =>
    t("since", { date: f.date(row.effectiveFrom) })

  const rowMenu = (
    row: ClassTeacher | SubjectTeacher,
    kind: "class" | "subject",
    subject?: string
  ) => {
    const update = can(`${kind}_teachers:update`)
    const del = can(`${kind}_teachers:delete`)
    if (!update && !del) return null
    const name = row.employee?.fullName ?? ""
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={
                subject
                  ? t("actionsForSubject", { name, subject })
                  : t("actionsFor", { name })
              }
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {update && (
            <DropdownMenuItem
              onClick={() => setAction({ kind: "handover", row, subject })}
            >
              {t("handover")}
            </DropdownMenuItem>
          )}
          {update && (
            <DropdownMenuItem
              onClick={() => setAction({ kind: "end", row, subject })}
            >
              {t("end")}
            </DropdownMenuItem>
          )}
          {del && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                remove.reset()
                setRemoving({ row, subject })
              }}
            >
              {t("remove")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  const history = [
    ...classRows
      .filter((r) => r.effectiveTo !== null)
      .map((r) => ({ row: r, role: t("classTeacher") })),
    ...subjectRows
      .filter((r) => r.effectiveTo !== null)
      .map((r) => ({ row: r, role: r.classSubject?.subject?.name ?? "" })),
  ].sort((a, b) => b.row.effectiveTo!.localeCompare(a.row.effectiveTo!))

  return (
    <div className="flex flex-col gap-6">
      {pickers}

      <Block
        title={t("classTeachersOf", { section: sectionName })}
        action={
          can("class_teachers:create") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setAction({ kind: "assignClass", sectionId: sectionId! })
              }
            >
              <PlusIcon data-icon="inline-start" />
              {t("assignClass")}
            </Button>
          )
        }
      >
        {current(classRows).length ? (
          <ul
            className="divide-y"
            aria-label={t("classTeachersOf", { section: sectionName })}
          >
            {current(classRows).map((row) => (
              <li key={row.id} className="flex items-center gap-3 py-2">
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <span className="font-medium">{row.employee?.fullName}</span>
                  {row.isPrimary && <Badge>{t("primaryBadge")}</Badge>}
                  <span className="text-sm text-muted-foreground">
                    {since(row)}
                  </span>
                </span>
                {rowMenu(row, "class")}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noClassTeacher")}</p>
        )}
      </Block>

      <Block title={t("subjectTeachersOf", { section: sectionName })}>
        {curriculum.data?.items.length ? (
          <ul
            className="divide-y"
            aria-label={t("subjectTeachersOf", { section: sectionName })}
          >
            {curriculum.data.items
              .slice()
              .sort((a, b) =>
                (a.subject?.name ?? "").localeCompare(b.subject?.name ?? "")
              )
              .map((cs) => {
                const subject = cs.subject?.name ?? ""
                const teachers = current(
                  subjectRows.filter((r) => r.classSubjectId === cs.id)
                )
                return (
                  <li
                    key={cs.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
                  >
                    <span className="w-full font-medium sm:w-40 sm:shrink-0">
                      {subject}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      {teachers.length ? (
                        teachers.map((row) => (
                          <span
                            key={row.id}
                            className="flex items-center gap-2"
                          >
                            <span className="flex-1">
                              {row.employee?.fullName}{" "}
                              <span className="text-sm text-muted-foreground">
                                {since(row)}
                              </span>
                            </span>
                            {rowMenu(row, "subject", subject)}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {t("noTeacher")}
                        </span>
                      )}
                    </span>
                    {can("subject_teachers:create") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={t("assignSubjectFor", { subject })}
                        onClick={() =>
                          setAction({
                            kind: "assignSubject",
                            sectionId: sectionId!,
                            classSubjectId: cs.id,
                            subject,
                          })
                        }
                      >
                        <PlusIcon data-icon="inline-start" />
                        {t("assign")}
                      </Button>
                    )}
                  </li>
                )
              })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noCurriculum")}</p>
        )}
      </Block>

      {history.length > 0 && (
        <Block title={t("history")}>
          <ul className="flex flex-col gap-1 text-sm" aria-label={t("history")}>
            {history.map(({ row, role }) => (
              <li key={row.id}>
                {t("historyRow", {
                  name: row.employee?.fullName ?? "",
                  role,
                  from: f.date(row.effectiveFrom),
                  to: f.date(row.effectiveTo!),
                })}
              </li>
            ))}
          </ul>
        </Block>
      )}

      <AssignmentSheet
        action={action}
        onClose={() => setAction(null)}
        sectionName={sectionName}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={t("removeTitle", {
          name: removing?.row.employee?.fullName ?? "",
        })}
        description={t("removeDescription")}
        confirmLabel={t("remove")}
        pending={remove.isPending}
        error={
          remove.error
            ? isApiError(remove.error) &&
              remove.error.code === "ASSIGNMENT_HISTORY"
              ? t("isHistory")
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

function Block({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
