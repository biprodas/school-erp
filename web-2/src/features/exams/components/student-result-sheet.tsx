"use client"

import { useMutation } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { ResultViewDto } from "~/api/generated/model"
import { resultRemarks } from "~/api/generated/tenant-results"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { Button } from "~/components/ui/button"
import { Label } from "~/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import { isFail } from "../results"
import { useComponentLabel } from "../use-component-label"
import { usePlaces, useScore } from "./result-tables"
import { StudentReportCard } from "./student-report-card"

/** Saving or reaching the end turns a button off without losing focus. */
const KEEPS_FOCUS = {
  focusableWhenDisabled: true,
  className: "data-disabled:cursor-default data-disabled:opacity-50",
}

/**
 * One student's whole result with each subject's parts, and the class
 * teacher's remarks. The arrows, and "Save and next", go through the list
 * it was opened from, so a class's remarks are written in one go.
 */
export function StudentResultSheet({
  open,
  onOpenChange,
  result,
  order,
  onShow,
  onSaved,
  cardsHref,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  result: ResultViewDto | null
  /** Result ids as listed on screen. */
  order: string[]
  onShow: (id: string) => void
  onSaved: (result: ResultViewDto) => void
  /** Where this result's report cards are made. */
  cardsHref: string
}) {
  const t = useTranslations("exams.results")
  const tf = useTranslations("forms")
  const ta = useTranslations("apiErrors")
  // Typed remarks and whose they are; null when nothing is changed.
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null)
  const [held, setHeld] = useState<{ open: boolean; go: string | null }>({
    open: false,
    go: null,
  })
  const text =
    draft && draft.id === result?.id ? draft.text : (result?.remarks ?? "")
  const dirty =
    open && !!result && text.trim() !== (result.remarks ?? "").trim()
  useUnsavedChanges(dirty)

  const at = result ? order.indexOf(result.id) : -1
  const previous = at > 0 ? order[at - 1] : null
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : null

  const save = useMutation({
    mutationFn: ({
      id,
      remarks,
    }: {
      id: string
      remarks: string
      go?: string
    }) => resultRemarks(id, { remarks }),
    onSuccess: (saved, { go: then }) => {
      onSaved(saved)
      setDraft(null)
      toast.add({ title: t("remarks.saved"), type: "success", timeout: 3000 })
      if (then) onShow(then)
    },
  })

  /** To another student, or away (null). */
  const go = (id: string | null) => {
    setDraft(null)
    save.reset()
    if (id) onShow(id)
    else onOpenChange(false)
  }
  const leave = (id: string | null) =>
    dirty ? setHeld({ open: true, go: id }) : go(id)

  const submit = (then?: string) => {
    if (!result) return
    if (dirty) {
      save.mutate({ id: result.id, remarks: text.trim(), go: then })
    } else if (then) go(then)
  }

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(want) => {
          if (!want && !save.isPending) leave(null)
        }}
      >
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          {result && (
            <>
              <SheetHeader>
                <SheetTitle>{result.name}</SheetTitle>
                <SheetDescription>
                  {[
                    t("sectionOf", { section: result.sectionName }),
                    result.rollNo && t("roll", { roll: result.rollNo }),
                    result.admissionNumber,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </SheetDescription>
              </SheetHeader>
              <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 *:shrink-0">
                <Marks result={result} />
                {result.canRemark ? (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="result-remarks">{t("remarks.label")}</Label>
                    <Textarea
                      id="result-remarks"
                      maxLength={1000}
                      placeholder={t("remarks.example")}
                      value={text}
                      onChange={(event) =>
                        setDraft({ id: result.id, text: event.target.value })
                      }
                    />
                    <p className="text-sm text-muted-foreground">
                      {t("remarks.hint")}
                    </p>
                  </div>
                ) : (
                  result.remarks && (
                    <div className="flex flex-col gap-1 text-sm">
                      <h3 className="font-medium">{t("remarks.label")}</h3>
                      <p className="break-words whitespace-pre-line">
                        {result.remarks}
                      </p>
                    </div>
                  )
                )}
                <StudentReportCard result={result} cardsHref={cardsHref} />
              </div>
              <SheetFooter className="border-t">
                {save.error && (
                  <p role="alert" className="text-sm text-destructive">
                    {ta(apiErrorMessage(save.error))}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1">
                    <Button
                      {...KEEPS_FOCUS}
                      variant="outline"
                      size="icon"
                      aria-label={t("previous")}
                      disabled={!previous || save.isPending}
                      onClick={() => leave(previous)}
                    >
                      <ChevronLeftIcon />
                    </Button>
                    <Button
                      {...KEEPS_FOCUS}
                      variant="outline"
                      size="icon"
                      aria-label={t("next")}
                      disabled={!next || save.isPending}
                      onClick={() => leave(next)}
                    >
                      <ChevronRightIcon />
                    </Button>
                  </div>
                  {result.canRemark && (
                    <div className="flex gap-2">
                      <Button
                        {...KEEPS_FOCUS}
                        variant={next ? "outline" : "default"}
                        disabled={!dirty || save.isPending}
                        onClick={() => submit()}
                      >
                        {t("remarks.save")}
                      </Button>
                      {next && (
                        <Button
                          {...KEEPS_FOCUS}
                          disabled={save.isPending}
                          onClick={() => submit(next)}
                        >
                          {t("remarks.saveNext")}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={held.open}
        onOpenChange={(want) => setHeld((h) => ({ ...h, open: want }))}
        title={tf("unsaved.discardTitle")}
        description={tf("unsaved.discardDescription")}
        confirmLabel={tf("unsaved.discard")}
        onConfirm={() => {
          setHeld((h) => ({ ...h, open: false }))
          go(held.go)
        }}
      />
    </>
  )
}

function Marks({ result }: { result: ResultViewDto }) {
  const t = useTranslations("exams.results")
  const f = useSchoolFormat()
  const part = useComponentLabel()
  const position = usePlaces()
  const hasGpa = result.gpa !== null
  const score = useScore(hasGpa)
  const facts = [
    [
      t("total"),
      t("outOf", {
        marks: f.number(result.total),
        full: f.number(result.fullMarks),
      }),
    ],
    [t(hasGpa ? "gpa" : "percentage"), score(result)],
    [t("grade"), result.grade],
    [t("outcome"), t(result.passed ? "pass" : "fail")],
    [t("positionSection"), position(result.positionSection)],
    [t("positionClass"), position(result.positionClass)],
    ...(result.graceUsed ? [[t("grace"), f.number(result.graceUsed)]] : []),
  ]
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Table>
        <TableCaption className="sr-only">
          {t("marksOf", { name: result.name })}
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t("subject")}</TableHead>
            <TableHead className="text-right">{t("marks")}</TableHead>
            <TableHead>{t("grade")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.subjects.map((s) => (
            <TableRow key={s.classSubjectId}>
              <TableCell className="whitespace-normal">
                <span className="flex flex-col">
                  <span>
                    {s.subjectName}
                    {s.isFourth && (
                      <span className="text-muted-foreground">
                        {" · "}
                        {t("fourth")}
                      </span>
                    )}
                  </span>
                  {s.components.length > 1 && (
                    <span className="text-sm text-muted-foreground">
                      {s.components
                        .filter((c) => !c.exempt)
                        .map((c) =>
                          t("part", {
                            part: part(c.code),
                            marks: c.absent
                              ? t("absent")
                              : f.number(c.value ?? 0),
                          })
                        )
                        .join(" · ")}
                    </span>
                  )}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {s.exempt
                  ? t("exempt")
                  : s.absent
                    ? t("absent")
                    : t("outOf", {
                        marks: f.number(s.marks),
                        full: f.number(s.fullMarks),
                      })}
              </TableCell>
              <TableCell className={cn(isFail(s) && "text-destructive")}>
                {s.grade ?? (s.exempt ? "–" : t(s.passed ? "pass" : "fail"))}
                {isFail(s) && s.grade && (
                  <span className="sr-only"> {t("failedMark")}</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
