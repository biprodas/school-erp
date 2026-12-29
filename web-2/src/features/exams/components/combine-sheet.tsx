"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { useExamFindAll } from "~/api/generated/tenant-exams"
import { resultDefinitionCreate } from "~/api/generated/tenant-results"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { toast } from "~/components/ui/toast"
import { ClassPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { parsePercent } from "~/lib/money"

interface SheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
}

/**
 * A combined result (PRD 6.9): some of the exams a class sits in the
 * session, each with its share, e.g. 30% half-yearly + 70% annual.
 */
export function CombineSheet({ open, onOpenChange, sessionId }: SheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {/* Mounted per opening, so the last choice doesn't linger. */}
        {open && (
          <Body sessionId={sessionId} onDone={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Body({
  sessionId,
  onDone,
}: {
  sessionId: string
  onDone: () => void
}) {
  const t = useTranslations("exams.results.combine")
  const ta = useTranslations("apiErrors")
  const tv = useTranslations("validation")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const [classId, setClassId] = useState<string | null>(null)
  const [name, setName] = useState("")
  /** Exam id → its share as typed; only the chosen exams. */
  const [weights, setWeights] = useState<Record<string, string>>({})
  const [checked, setChecked] = useState(false)

  const exams = useExamFindAll(
    { academicYearId: sessionId, classId: classId ?? undefined, limit: 100 },
    { query: { enabled: !!classId } }
  )
  const options = classId ? (exams.data?.items ?? []) : []
  const chosen = options.filter((e) => weights[e.id] !== undefined)
  /** In hundredths of a percent; null when it isn't a share. */
  const shareOf = (id: string) => parsePercent(weights[id] ?? "") || null
  const total = chosen.reduce((sum, e) => sum + (shareOf(e.id) ?? 0), 0)
  const problems = {
    classId: classId ? null : tv("required"),
    name: name.trim() ? null : tv("required"),
    exams: chosen.length < 2 ? t("chooseTwo") : null,
    weights: chosen.some((e) => !shareOf(e.id)),
  }

  const create = useMutation({
    mutationFn: (body: Parameters<typeof resultDefinitionCreate>[0]) =>
      resultDefinitionCreate(body),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/result-definitions")
      toast.add({ title: t("created"), type: "success", timeout: 4000 })
      onDone()
    },
  })
  const failure = create.error
    ? isApiError(create.error) &&
      create.error.code === "RESULT_DEFINITION_EXISTS"
      ? t("nameTaken")
      : ta(apiErrorMessage(create.error))
    : null

  return (
    <form
      noValidate
      className="flex h-full min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (!classId || Object.values(problems).some(Boolean)) return
        create.mutate({
          academicYearId: sessionId,
          classId,
          name: name.trim(),
          items: chosen.map((e) => ({
            examId: e.id,
            weight: shareOf(e.id)! / 100,
          })),
        })
      }}
    >
      <SheetHeader>
        <SheetTitle>{t("title")}</SheetTitle>
        <SheetDescription>{t("description")}</SheetDescription>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
        <ClassPicker
          value={classId}
          onChange={(id) => {
            setClassId(id)
            setWeights({})
          }}
          error={(checked && problems.classId) || undefined}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="combine-name">{t("name")}</Label>
          <Input
            id="combine-name"
            autoComplete="off"
            maxLength={120}
            placeholder={t("nameExample")}
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-invalid={(checked && !!problems.name) || undefined}
            aria-describedby={
              checked && problems.name ? "combine-name-error" : undefined
            }
          />
          {checked && problems.name && (
            <p id="combine-name-error" className="text-sm text-destructive">
              {problems.name}
            </p>
          )}
        </div>
        {classId && (
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-sm font-medium">{t("exams")}</legend>
            {exams.error ? (
              <p role="alert" className="text-sm text-destructive">
                {ta(apiErrorMessage(exams.error))}
              </p>
            ) : exams.data && options.length < 2 ? (
              <p className="text-sm text-muted-foreground">{t("tooFew")}</p>
            ) : (
              options.map((exam) => {
                const on = weights[exam.id] !== undefined
                const bad = checked && on && !shareOf(exam.id)
                return (
                  <div key={exam.id} className="flex items-center gap-3">
                    <label className="flex min-h-9 min-w-0 flex-1 items-center gap-3 text-sm">
                      <Checkbox
                        checked={on}
                        onCheckedChange={(next) =>
                          setWeights((now) => {
                            const rest = { ...now }
                            if (next) rest[exam.id] = String(exam.weight)
                            else delete rest[exam.id]
                            return rest
                          })
                        }
                      />
                      <span className="break-words">{exam.name}</span>
                    </label>
                    {on && (
                      <span className="flex items-center gap-1 text-sm">
                        <Input
                          className="w-20 text-right"
                          inputMode="decimal"
                          autoComplete="off"
                          aria-label={t("shareOf", { exam: exam.name })}
                          aria-invalid={bad || undefined}
                          value={weights[exam.id]}
                          onChange={(event) =>
                            setWeights((now) => ({
                              ...now,
                              [exam.id]: event.target.value,
                            }))
                          }
                        />
                        %
                      </span>
                    )}
                  </div>
                )
              })
            )}
            {chosen.length > 0 && (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {total === 10_000
                  ? t("totalFull")
                  : t("total", { total: f.percent(total / 100) })}
              </p>
            )}
            {checked && (problems.exams || problems.weights) && (
              <p role="alert" className="text-sm text-destructive">
                {problems.exams ?? t("badShare")}
              </p>
            )}
          </fieldset>
        )}
      </div>
      <SheetFooter className="border-t">
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        <Button type="submit" disabled={create.isPending}>
          {t("create")}
        </Button>
      </SheetFooter>
    </form>
  )
}
