"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { Class, Exam, ExamSubjectViewDto } from "~/api/generated/model"
import { useClassSubjectFindAll } from "~/api/generated/tenant-class-subjects"
import { examAddSubjects } from "~/api/generated/tenant-exams"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/**
 * Adds to an exam: whole classes (every subject of their curriculum), or
 * with `schoolClass`, chosen subjects of a class that already sits it.
 */
export function AddSubjectsSheet({
  open,
  onOpenChange,
  ...props
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
} & BodyProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {/* Mounted per opening, so the last choice doesn't linger. */}
        {open && <Body {...props} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

interface BodyProps {
  exam: Exam
  /** What the exam has now. */
  subjects: ExamSubjectViewDto[]
  classes: Class[]
  schoolClass: Class | null
}

function Body({
  exam,
  subjects,
  classes,
  schoolClass,
  onDone,
}: BodyProps & { onDone: () => void }) {
  const t = useTranslations("exams.detail")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const [chosen, setChosen] = useState<string[]>([])
  const curriculum = useClassSubjectFindAll(
    {
      classId: schoolClass?.id,
      academicYearId: exam.academicYearId,
      limit: 100,
    },
    { query: { enabled: schoolClass !== null } }
  )

  const options = schoolClass
    ? (curriculum.data?.items ?? [])
        .filter((cs) => !subjects.some((s) => s.classSubjectId === cs.id))
        .map((cs) => ({ id: cs.id, label: cs.subject?.name ?? "–" }))
    : classes
        .filter((c) => !subjects.some((s) => s.classId === c.id))
        .map((c) => ({ id: c.id, label: c.name }))

  const add = useMutation({
    mutationFn: (ids: string[]) =>
      examAddSubjects(
        exam.id,
        schoolClass ? { classSubjectIds: ids } : { classIds: ids }
      ),
    onSuccess: async (all, ids) => {
      await invalidateApi(queryClient, `/api/exams/${exam.id}`)
      // A class without a curriculum in the session adds nothing.
      const without = schoolClass
        ? []
        : classes.filter(
            (c) => ids.includes(c.id) && !all.some((s) => s.classId === c.id)
          )
      if (without.length) {
        toast.add({
          title: t("noCurriculum", {
            classes: without.map((c) => c.name).join(", "),
          }),
          type: "warning",
        })
      } else {
        toast.add({
          title: t("subjectsAdded"),
          type: "success",
          timeout: 4000,
        })
      }
      onDone()
    },
  })

  const loading = schoolClass !== null && curriculum.isPending
  const error = add.error ?? (schoolClass ? curriculum.error : null)
  const all = options.length > 0 && chosen.length === options.length

  return (
    <form
      className="flex h-full min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        if (chosen.length) add.mutate(chosen)
      }}
    >
      <SheetHeader>
        <SheetTitle>
          {schoolClass
            ? t("addSubjectsTo", { className: schoolClass.name })
            : t("addClasses")}
        </SheetTitle>
        <SheetDescription>
          {schoolClass ? t("addSubjectsHint") : t("addClassesHint")}
        </SheetDescription>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
        {loading ? (
          <div role="status" aria-label={t("loading")}>
            <Skeleton className="h-24" />
          </div>
        ) : options.length === 0 ? (
          !error && (
            <p className="text-sm text-muted-foreground">
              {schoolClass ? t("allSubjectsIn") : t("allClassesIn")}
            </p>
          )
        ) : (
          <>
            <label className="flex min-h-9 items-center gap-3 border-b pb-2 text-sm font-medium">
              <Checkbox
                checked={all}
                indeterminate={chosen.length > 0 && !all}
                onCheckedChange={() =>
                  setChosen(all ? [] : options.map((o) => o.id))
                }
              />
              {t("selectAll")}
            </label>
            {options.map((option) => (
              <label
                key={option.id}
                className="flex min-h-9 items-center gap-3 text-sm"
              >
                <Checkbox
                  checked={chosen.includes(option.id)}
                  onCheckedChange={(checked) =>
                    setChosen((ids) =>
                      checked
                        ? [...ids, option.id]
                        : ids.filter((id) => id !== option.id)
                    )
                  }
                />
                {option.label}
              </label>
            ))}
          </>
        )}
      </div>
      <SheetFooter className="border-t">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {ta(apiErrorMessage(error))}
          </p>
        )}
        <Button type="submit" disabled={!chosen.length || add.isPending}>
          {t("addConfirm")}
        </Button>
      </SheetFooter>
    </form>
  )
}
