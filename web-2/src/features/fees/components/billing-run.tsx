"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type { BillingPreviewDto } from "~/api/generated/model"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  invoiceGenerate,
  invoicePreview,
  useInvoiceRuns,
} from "~/api/generated/tenant-fees"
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
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { JobProgress, useJob } from "~/features/jobs/jobs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/**
 * Billing a month (PRD 6.10, workflow 7.3 step 2): choose the month and
 * classes (none ticked = every class), preview what would be billed per
 * class, then run it as a job. A run only adds what isn't billed yet, so
 * running a month again is safe.
 */
export function BillingRunSheet({
  open,
  onOpenChange,
  onShowInvoices,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After the run: show the month's invoices. */
  onShowInvoices: (period: string) => void
}) {
  const t = useTranslations("fees.billing")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const today = useSchoolToday()
  const [period, setPeriod] = useState(today.slice(0, 7))
  const [classIds, setClassIds] = useState<string[]>([])
  const [preview, setPreview] = useState<BillingPreviewDto | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const classes = useClassFindAll({ limit: 100 }, { query: { enabled: open } })
  const runs = useInvoiceRuns({ query: { enabled: open } })
  const job = useJob(jobId)

  const body = { period, ...(classIds.length && { classIds }) }
  const previewing = useMutation({
    mutationFn: () => invoicePreview(body),
    onSuccess: setPreview,
  })
  const run = useMutation({
    mutationFn: () => invoiceGenerate(body),
    onSuccess: (started) => setJobId(started.id),
  })

  // The run finished: the invoice list and the runs are out of date.
  const jobStatus = job.data?.status
  useEffect(() => {
    if (jobStatus === "succeeded") {
      void invalidateApi(queryClient, "/api/invoices", "/api/fees")
    }
  }, [jobStatus, queryClient])

  /** Starts over (the month or classes changed, or the sheet reopened). */
  const reset = () => {
    setPreview(null)
    setJobId(null)
    previewing.reset()
    run.reset()
  }
  const close = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const errorText = (error: unknown) =>
    isApiError(error) && error.code === "PERIOD_OUTSIDE_SESSION"
      ? t("outsideSession")
      : ta(apiErrorMessage(error))
  const result = job.data?.result as
    { invoicesCreated?: number; linesCreated?: number } | null | undefined
  const running = run.isPending || (jobId !== null && jobStatus !== "failed")

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-4 px-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="billing-period">{t("month")}</Label>
            <Input
              id="billing-period"
              type="month"
              className="w-48"
              value={period}
              disabled={running}
              onChange={(event) => {
                reset()
                setPeriod(event.target.value)
              }}
            />
          </div>

          <fieldset className="flex flex-col gap-2" disabled={running}>
            <legend className="mb-1 text-sm font-medium">{t("classes")}</legend>
            <p className="text-sm text-muted-foreground">{t("classesHint")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {classes.data?.items.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={classIds.includes(c.id)}
                    onCheckedChange={(checked) => {
                      reset()
                      setClassIds((ids) =>
                        checked
                          ? [...ids, c.id]
                          : ids.filter((id) => id !== c.id)
                      )
                    }}
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>

          {previewing.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errorText(previewing.error)}
            </p>
          )}

          {preview && (
            <section
              aria-labelledby="preview-heading"
              className="flex flex-col gap-2"
            >
              <h3 id="preview-heading" className="font-medium">
                {t("previewTitle", { month: f.month(preview.period) })}
              </h3>
              {preview.totals.students === 0 ? (
                <p className="text-sm text-muted-foreground">{t("noFees")}</p>
              ) : (
                <>
                  <Table>
                    <caption className="sr-only">
                      {t("previewTitle", { month: f.month(preview.period) })}
                    </caption>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("class")}</TableHead>
                        <TableHead className="text-right">
                          {t("toBill")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("lines")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("amount")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.classes.map((c) => (
                        <TableRow key={c.classId}>
                          <TableCell>{c.className}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {t("ofStudents", {
                              count: f.number(c.studentsToBill),
                              total: f.number(c.students),
                            })}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {f.number(c.lines)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {f.money(c.net)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow>
                        <TableCell>{t("total")}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {t("ofStudents", {
                            count: f.number(preview.totals.studentsToBill),
                            total: f.number(preview.totals.students),
                          })}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {f.number(preview.totals.lines)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {f.money(preview.totals.net)}
                        </TableCell>
                      </TableRow>
                    </TableFooter>
                  </Table>
                  <p className="text-sm text-muted-foreground">
                    {preview.totals.lines === 0
                      ? t("allBilled", { month: f.month(preview.period) })
                      : t("discountLine", {
                          amount: f.money(preview.totals.amount),
                          discount: f.money(preview.totals.discount),
                        })}
                  </p>
                </>
              )}
            </section>
          )}

          {run.isError && (
            <p role="alert" className="text-sm text-destructive">
              {errorText(run.error)}
            </p>
          )}
          {jobId && <JobProgress jobId={jobId} label={t("running")} />}
          {jobStatus === "succeeded" && result && (
            <p className="text-sm">
              {t("made", {
                invoices: result.invoicesCreated ?? 0,
                lines: result.linesCreated ?? 0,
              })}
            </p>
          )}

          {!!runs.data?.length && (
            <section
              aria-labelledby="runs-heading"
              className="flex flex-col gap-1"
            >
              <h3 id="runs-heading" className="text-sm font-medium">
                {t("recentRuns")}
              </h3>
              <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                {runs.data.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    {t("runLine", {
                      month: f.month(r.period),
                      when: f.dateTime(r.createdAt),
                      invoices: r.invoicesCreated,
                      by: r.automatic ? t("automatic") : t("byHand"),
                    })}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <SheetFooter className="flex-row flex-wrap gap-2">
          {jobStatus === "succeeded" ? (
            <Button
              onClick={() => {
                onShowInvoices(period)
                close(false)
              }}
            >
              {t("showInvoices")}
            </Button>
          ) : (
            <>
              <Button
                variant={preview ? "outline" : "default"}
                disabled={!period || previewing.isPending || running}
                onClick={() => previewing.mutate()}
              >
                {preview ? t("previewAgain") : t("preview")}
              </Button>
              {preview && preview.totals.lines > 0 && (
                <Button disabled={running} onClick={() => run.mutate()}>
                  {t("bill", { count: preview.totals.studentsToBill })}
                </Button>
              )}
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
