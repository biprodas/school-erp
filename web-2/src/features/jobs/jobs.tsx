"use client"

import { DownloadIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { create } from "zustand"

import type { JobDetailDto } from "~/api/generated/model"
import { useJobFindOne } from "~/api/generated/tenant-jobs"
import { Button } from "~/components/ui/button"
import { Progress } from "~/components/ui/progress"
import { toast } from "~/components/ui/toast"

/** Polling slows from 1 s to 5 s as a job runs on. */
export const pollDelay = (attempt: number) =>
  Math.min(1000 * 1.5 ** attempt, 5000)

const isDone = (job: JobDetailDto | undefined) =>
  job?.status === "succeeded" || job?.status === "failed"

/**
 * A background job (imports, exports, PDFs, billing runs) from
 * `GET /jobs/:id`, polled until it succeeds or fails.
 */
export function useJob(jobId: string | null) {
  return useJobFindOne(jobId ?? "", {
    query: {
      enabled: !!jobId,
      // Evaluated on every change, not once per poll: derive the delay from
      // the number of answers so far rather than counting calls.
      refetchInterval: (query) =>
        isDone(query.state.data)
          ? false
          : pollDelay(Math.max(query.state.dataUpdateCount - 1, 0)),
      refetchIntervalInBackground: true,
    },
  })
}

/** Opens a job's file (a short-lived signed URL). */
export function downloadJobFile(url: string) {
  window.location.assign(url)
}

/**
 * A job's progress where it was started: a bar while it runs, then the
 * download (when it made a file) or the failure.
 */
export function JobProgress({
  jobId,
  label,
}: {
  jobId: string
  /** What is being done, e.g. "Exporting students". */
  label: string
}) {
  const t = useTranslations("jobs")
  const { data: job, error } = useJob(jobId)

  if (error || job?.status === "failed") {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("failed", { label })}
      </p>
    )
  }
  if (job?.status === "succeeded") {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm" role="status">
        <span>{t("done", { label })}</span>
        {job.downloadUrl && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => downloadJobFile(job.downloadUrl!)}
          >
            <DownloadIcon data-icon="inline-start" />
            {t("download")}
          </Button>
        )}
      </div>
    )
  }
  const progress = job?.progress ?? 0
  return (
    <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
      <div className="flex justify-between gap-2 text-sm">
        <span>
          {job?.status === "running" ? label : t("queued", { label })}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {t("percent", { value: progress })}
        </span>
      </div>
      <Progress value={progress} aria-label={label} />
    </div>
  )
}

interface TrackedJob {
  id: string
  label: string
}

const useTrackedJobs = create<{
  jobs: TrackedJob[]
  add: (job: TrackedJob) => void
  remove: (id: string) => void
}>((set) => ({
  jobs: [],
  add: (job) =>
    set((state) =>
      state.jobs.some((j) => j.id === job.id)
        ? state
        : { jobs: [...state.jobs, job] }
    ),
  remove: (id) =>
    set((state) => ({ jobs: state.jobs.filter((j) => j.id !== id) })),
}))

/**
 * Follows a job after its page is left: `JobWatcher` (in the shell) tells
 * when it is done, with the download when it made a file.
 */
export function trackJob(job: TrackedJob) {
  useTrackedJobs.getState().add(job)
}

/** Mounted once in the shell: one quiet poller per tracked job. */
export function JobWatcher() {
  const jobs = useTrackedJobs((state) => state.jobs)
  return jobs.map((job) => <WatchedJob key={job.id} job={job} />)
}

function WatchedJob({ job }: { job: TrackedJob }) {
  const t = useTranslations("jobs")
  const remove = useTrackedJobs((state) => state.remove)
  const { data, error } = useJob(job.id)

  useEffect(() => {
    if (error || data?.status === "failed") {
      toast.add({
        title: t("failed", { label: job.label }),
        type: "error",
        timeout: 8000,
      })
      remove(job.id)
    } else if (data?.status === "succeeded") {
      const url = data.downloadUrl
      toast.add({
        title: t("done", { label: job.label }),
        type: "success",
        timeout: url ? 15000 : 5000,
        ...(url && {
          actionProps: {
            children: t("download"),
            onClick: () => downloadJobFile(url),
          },
        }),
      })
      remove(job.id)
    }
  }, [data, error, job, remove, t])

  return null
}

/** For tests: stop following every job. */
export const resetTrackedJobs = () => useTrackedJobs.setState({ jobs: [] })
