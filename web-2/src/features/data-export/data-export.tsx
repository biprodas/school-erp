"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CircleAlertIcon, DownloadIcon, FolderDownIcon } from "lucide-react"
import { useTranslations } from "next-intl"

import type { DataExportDto } from "~/api/generated/model"
import { jobFindOne } from "~/api/generated/tenant-jobs"
import {
  dataExportStart,
  useDataExportFindLatest,
} from "~/api/generated/tenant-settings"
import { NoAccess } from "~/components/no-access"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { Spinner } from "~/components/ui/spinner"
import { usePermissions } from "~/features/access/use-permissions"
import { downloadJobFile } from "~/features/jobs/jobs"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

const EXPORTS = "/api/settings/export"
const POLL_MS = 2000

const isUnderWay = ({ status }: DataExportDto) =>
  status === "queued" || status === "running"

/**
 * `/app/settings/export` (PRD 6.24): a zip of all the school's data, made
 * as a job. School admins only, like the endpoint.
 */
export function DataExport() {
  const t = useTranslations("dataExport")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const { isAdmin } = usePermissions()
  const exports = useDataExportFindLatest({
    query: {
      enabled: isAdmin,
      refetchInterval: ({ state }) =>
        state.data?.some(isUnderWay) ? POLL_MS : false,
    },
  })
  const start = useMutation({
    mutationFn: () => dataExportStart(),
    onSuccess: () => invalidateApi(queryClient, EXPORTS),
  })

  if (!isAdmin) return <NoAccess />
  const making = exports.data?.some(isUnderWay) ?? false

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col items-start gap-4">
        <p className="text-sm">{t("what")}</p>
        <p className="text-sm text-muted-foreground">{t("private")}</p>
        <Button
          disabled={start.isPending || making || !exports.data}
          onClick={() => start.mutate()}
        >
          <FolderDownIcon />
          {t("start")}
        </Button>
        {start.error && (
          <p role="alert" className="text-sm text-destructive">
            {ta(apiErrorMessage(start.error))}
          </p>
        )}
        <p role="status" className="text-sm text-muted-foreground empty:hidden">
          {making && t("leave")}
        </p>
      </section>
      <section className="flex flex-col gap-3">
        <h2 id="latest-exports" className="font-medium">
          {t("latest")}
        </h2>
        {exports.isError ? (
          <Alert variant="destructive" role="alert">
            <CircleAlertIcon />
            <AlertDescription className="flex flex-col items-start gap-2">
              {t("loadFailed")}
              <Button
                variant="outline"
                size="sm"
                onClick={() => exports.refetch()}
              >
                {t("retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : !exports.data ? (
          <Skeleton className="h-20 rounded-xl" />
        ) : exports.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <ul
            aria-labelledby="latest-exports"
            className="divide-y rounded-xl border bg-card"
          >
            {exports.data.map((item) => (
              <ExportRow key={item.id} item={item} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function ExportRow({ item }: { item: DataExportDto }) {
  const t = useTranslations("dataExport")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const when = f.dateTime(item.createdAt)
  // The link lives for minutes, so each click asks for its own.
  const download = useMutation({
    mutationFn: () => jobFindOne(item.id),
    onSuccess: ({ downloadUrl }) => {
      if (downloadUrl) downloadJobFile(downloadUrl)
    },
  })

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <span className="font-medium">{when}</span>
        {isUnderWay(item) ? (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Spinner aria-hidden="true" />
            {t("preparing")}
          </span>
        ) : item.status === "failed" ? (
          <span className="text-destructive">{t("failed")}</span>
        ) : (
          item.tables !== null &&
          item.rows !== null && (
            <span className="text-muted-foreground">
              {t("holds", {
                tables: f.number(item.tables),
                rows: f.number(item.rows),
              })}
            </span>
          )
        )}
        {download.error && (
          <span role="alert" className="text-destructive">
            {ta(apiErrorMessage(download.error))}
          </span>
        )}
      </div>
      {item.status === "succeeded" && (
        <Button
          variant="outline"
          disabled={download.isPending}
          aria-label={t("downloadLabel", { when })}
          onClick={() => download.mutate()}
        >
          <DownloadIcon />
          {t("download")}
        </Button>
      )}
    </li>
  )
}
