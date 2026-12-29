"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type {
  ResultDefinitionAction,
  ResultDefinitionViewDto,
} from "~/api/generated/model"
import {
  resultDefinitionPublish,
  resultDefinitionRemove,
  resultDefinitionTabulate,
} from "~/api/generated/tenant-results"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { Button } from "~/components/ui/button"
import { toast } from "~/components/ui/toast"
import { JobProgress, useJob } from "~/features/jobs/jobs"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { phaseOf } from "../results"

/**
 * Working a result out, publishing it and deleting a combined one, as the
 * backend allows (`actions`). Each is asked first, except working it out
 * for the first time, which changes nothing anyone sees.
 */
export function ResultActions({
  definition,
  students,
  onDeleted,
}: {
  definition: ResultDefinitionViewDto
  /** How many have a result, for the question before publishing. */
  students: number
  onDeleted: () => void
}) {
  const t = useTranslations("exams.results.actions")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const { id, actions, status } = definition
  const [jobId, setJobId] = useState<string | null>(null)
  // What the dialog asks is fixed when it opens.
  const [asking, setAsking] = useState<{
    open: boolean
    action: ResultDefinitionAction
    published: boolean
  }>({ open: false, action: "publish", published: false })
  const close = () => setAsking((s) => ({ ...s, open: false }))
  const refresh = () =>
    invalidateApi(
      queryClient,
      "/api/result-definitions",
      // Publishing marks the sheets published.
      "/api/mark-sheets",
      "/api/exams"
    )

  const act = useMutation({
    mutationFn: async (action: ResultDefinitionAction) => {
      if (action === "tabulate") return resultDefinitionTabulate(id)
      if (action === "publish") await resultDefinitionPublish(id)
      else await resultDefinitionRemove(id)
      return null
    },
    onSuccess: async (job, action) => {
      if (job) {
        setJobId(job.id)
        close()
        return
      }
      // Leave first: the deleted result must not be read again.
      if (action === "delete") onDeleted()
      await refresh()
      toast.add({
        title: t(action === "delete" ? "deleted" : "published"),
        type: "success",
        timeout: 4000,
      })
      close()
    },
    onError: (error, action) => {
      if (isApiError(error) && error.status === 409) void refresh()
      if (action === "tabulate" && !asking.open) {
        toast.add({ title: ta(apiErrorMessage(error)), type: "error" })
      }
    },
  })

  const job = useJob(jobId)
  const finished = job.data?.status === "succeeded"
  useEffect(() => {
    if (!finished) return
    void invalidateApi(queryClient, "/api/result-definitions").then(() =>
      setJobId(null)
    )
  }, [finished, queryClient])
  const running =
    jobId !== null && !finished && !job.error && job.data?.status !== "failed"

  const ask = (action: ResultDefinitionAction) => {
    act.reset()
    setAsking({ open: true, action, published: status.published })
  }
  const again = status.current
  const { action } = asking
  if (!actions.length && !asking.open && !jobId) return null

  return (
    <div className="flex flex-col items-start gap-3 sm:items-end">
      <div className="flex flex-wrap gap-2">
        {actions.includes("delete") && (
          <Button variant="outline" onClick={() => ask("delete")}>
            {t("delete")}
          </Button>
        )}
        {actions.includes("tabulate") && (
          <Button
            variant={again ? "outline" : "default"}
            disabled={running || act.isPending}
            onClick={() => (again ? ask("tabulate") : act.mutate("tabulate"))}
          >
            {t(again ? "tabulateAgain" : "tabulate")}
          </Button>
        )}
        {actions.includes("publish") && (
          <Button disabled={running} onClick={() => ask("publish")}>
            {t("publish")}
          </Button>
        )}
      </div>
      {jobId && (
        <div className="w-full sm:w-64">
          <JobProgress jobId={jobId} label={t("working")} />
        </div>
      )}
      <ConfirmDialog
        open={asking.open}
        onOpenChange={(open) => setAsking((s) => ({ ...s, open }))}
        destructive={action === "delete"}
        title={t(`confirm.${action}.title`, {
          name: definition.name,
          className: definition.schoolClass?.name ?? "",
        })}
        description={
          action === "publish"
            ? t("confirm.publish.description", { count: students })
            : action === "tabulate" && asking.published
              ? t("confirm.tabulate.published")
              : t(`confirm.${action}.description`, { count: students })
        }
        confirmLabel={t(action === "tabulate" ? "tabulateAgain" : action)}
        pending={act.isPending}
        error={
          !act.error
            ? null
            : isApiError(act.error) && act.error.status === 409
              ? t(phaseOf(status) === "published" ? "already" : "changed")
              : ta(apiErrorMessage(act.error))
        }
        onConfirm={() => act.mutate(action)}
      />
    </div>
  )
}
