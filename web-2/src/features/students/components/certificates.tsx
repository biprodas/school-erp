"use client"

import {
  keepPreviousData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, parseAsStringLiteral } from "nuqs"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import {
  CertificateStatus,
  CertificateType,
  type Certificate,
} from "~/api/generated/model"
import {
  certificateIssue,
  certificatePdf,
  certificateRevoke,
  useCertificateFindAll,
} from "~/api/generated/tenant-certificates"
import { ConfirmDialog } from "~/components/confirm-dialog"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { SelectFilter } from "~/components/data-table/data-table-filters"
import { useListParams } from "~/components/data-table/use-list-params"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { trackJob } from "~/features/jobs/jobs"
import { StudentPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { certificateSchema, type CertificateForm } from "../schemas"

const TYPES = Object.values(CertificateType)
const STATUSES = Object.values(CertificateStatus)
const col = columnHelper<Certificate>()

/**
 * `/app/students/certificates` (PRD 6.6): transfer, testimonial,
 * character and study certificates. Each has a serial and a QR code that
 * anyone can check online; a PDF is made in the background; a wrong one
 * is revoked with a reason, never deleted.
 */
export function Certificates() {
  const t = useTranslations("students.certificates")
  const tTable = useTranslations("dataTable")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()

  const list = useListParams({
    student: parseAsString,
    type: parseAsStringLiteral(TYPES),
    status: parseAsStringLiteral(STATUSES),
  })
  const { student, type, status } = list.filters
  const query = useCertificateFindAll(
    {
      page: list.page,
      limit: list.pageSize,
      ...(student && { studentId: student }),
      ...(type && { type }),
      ...(status && { status }),
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const [issuing, setIssuing] = useState(false)
  const [revoking, setRevoking] = useState<Certificate | null>(null)

  const pdf = useMutation({
    mutationFn: (c: Certificate) => certificatePdf(c.id),
    onSuccess: (job, c) => {
      trackJob({ id: job.id, label: t("pdfLabel", { serial: c.serial }) })
      toast.add({ title: t("pdfStarted"), type: "success", timeout: 4000 })
    },
    onError: (error) =>
      toast.add({
        title: ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })
  const revoke = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      certificateRevoke(id, { reason }),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/certificates")
      setRevoking(null)
      toast.add({ title: t("revoked"), type: "success", timeout: 4000 })
    },
  })

  const columns = [
    col.accessor("serial", { header: t("serial"), enableHiding: false }),
    col.accessor((row) => row.data.studentName, {
      id: "student",
      header: t("student"),
      cell: ({ row }) => (
        <Link
          href={`/app/students/${row.original.studentId}`}
          className="flex flex-col hover:underline"
        >
          <span className="font-medium">{row.original.data.studentName}</span>
          <span className="text-sm text-muted-foreground">
            {row.original.data.admissionNumber}
          </span>
        </Link>
      ),
    }),
    col.accessor("type", {
      header: t("type"),
      cell: ({ row }) => t(`types.${row.original.type}`),
    }),
    col.accessor("issuedAt", {
      header: t("issuedAt"),
      cell: ({ getValue }) => f.date(getValue()),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ row }) => (
        <span className="flex flex-col gap-1">
          <Badge
            variant={
              row.original.status === "valid" ? "default" : "destructive"
            }
            className="self-start"
          >
            {t(`statuses.${row.original.status}`)}
          </Badge>
          {row.original.revokeReason && (
            <span className="text-sm text-muted-foreground">
              {row.original.revokeReason}
            </span>
          )}
        </span>
      ),
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">{t("actions")}</span>,
      cell: ({ row }) => (
        <span className="flex justify-end gap-1">
          {row.original.status === "valid" && (
            <Button
              size="sm"
              variant="ghost"
              disabled={pdf.isPending}
              aria-label={t("pdfOf", { serial: row.original.serial })}
              onClick={() => pdf.mutate(row.original)}
            >
              {t("pdf")}
            </Button>
          )}
          {row.original.status === "valid" &&
            can(permissions, "certificates:revoke") && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                aria-label={t("revokeOf", { serial: row.original.serial })}
                onClick={() => {
                  revoke.reset()
                  setRevoking(row.original)
                }}
              >
                {t("revoke")}
              </Button>
            )}
        </span>
      ),
    }),
  ] satisfies DataTableColumn<Certificate>[]

  const add = (
    <Can permission="certificates:issue">
      <Button onClick={() => setIssuing(true)}>
        <PlusIcon data-icon="inline-start" />
        {t("issue")}
      </Button>
    </Can>
  )

  return (
    <>
      <DataTable
        caption={t("caption")}
        columns={columns}
        data={query.data}
        getRowId={(row) => row.id}
        paging={list}
        isPending={query.isPending}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error}
        onRetry={() => void query.refetch()}
        filtered={list.filtered}
        onClearFilters={list.clearFilters}
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: add,
        }}
        toolbar={
          <>
            <StudentPicker
              className="w-full sm:w-56"
              label={t("student")}
              value={student}
              onChange={(id) => list.setFilter("student", id)}
              clearable
            />
            <SelectFilter
              label={t("type")}
              allLabel={tTable("all")}
              value={type}
              onChange={(value) => list.setFilter("type", value)}
              options={TYPES.map((value) => ({
                value,
                label: t(`types.${value}`),
              }))}
            />
            <SelectFilter
              label={t("status")}
              allLabel={tTable("all")}
              value={status}
              onChange={(value) => list.setFilter("status", value)}
              options={STATUSES.map((value) => ({
                value,
                label: t(`statuses.${value}`),
              }))}
            />
            <div className="sm:ml-auto">{add}</div>
          </>
        }
      />
      <IssueSheet open={issuing} onOpenChange={setIssuing} />
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={t("revokeTitle", { serial: revoking?.serial ?? "" })}
        description={t("revokeDescription")}
        confirmLabel={t("revoke")}
        reason={{ label: t("revokeReason") }}
        pending={revoke.isPending}
        error={revoke.error ? ta(apiErrorMessage(revoke.error)) : null}
        onConfirm={(reason) => {
          if (revoking) revoke.mutate({ id: revoking.id, reason })
        }}
      />
    </>
  )
}

const EMPTY: CertificateForm = {
  studentId: "",
  type: "testimonial",
  conduct: "",
  leavingReason: "",
  remarks: "",
}

function IssueSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("students.certificates")
  const queryClient = useQueryClient()

  const sheet = useMutationForm({
    schema: certificateSchema,
    defaultValues: EMPTY,
    submit: (form) =>
      certificateIssue(form.studentId, {
        type: form.type,
        remarks: form.remarks || undefined,
        ...(form.type === "tc"
          ? { leavingReason: form.leavingReason || undefined }
          : form.type !== "study" && {
              conduct: form.conduct || undefined,
            }),
      }),
    onSuccess: async (certificate) => {
      await invalidateApi(queryClient, "/api/certificates")
      toast.add({
        title: t("issued", { serial: certificate.serial }),
        type: "success",
        timeout: 6000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control, watch } = sheet.form
  const kind = watch("type")

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("issue")}
      description={t("issueDescription")}
      form={sheet}
      submitLabel={t("issueSubmit")}
    >
      <Controller
        control={control}
        name="studentId"
        render={({ field }) => (
          <StudentPicker
            label={t("student")}
            value={field.value || null}
            onChange={(id) => field.onChange(id ?? "")}
            error={sheet.errorOf("studentId")}
            required
          />
        )}
      />
      <FormField id="certificate-type" label={t("type")}>
        <FormSelect id="certificate-type" control={control} name="type">
          {TYPES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`types.${value}`)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {kind === "tc" && (
        <FormField
          id="certificate-leaving"
          label={t("leavingReasonOptional")}
          error={sheet.errorOf("leavingReason")}
        >
          <Input
            id="certificate-leaving"
            {...register("leavingReason")}
            {...ariaFor("certificate-leaving", sheet.errorOf("leavingReason"))}
          />
        </FormField>
      )}
      {(kind === "testimonial" || kind === "character") && (
        <FormField
          id="certificate-conduct"
          label={t("conductOptional")}
          error={sheet.errorOf("conduct")}
        >
          <Input
            id="certificate-conduct"
            placeholder={t("conductPlaceholder")}
            {...register("conduct")}
            {...ariaFor("certificate-conduct", sheet.errorOf("conduct"))}
          />
        </FormField>
      )}
      <FormField
        id="certificate-remarks"
        label={t("remarksOptional")}
        error={sheet.errorOf("remarks")}
      >
        <Textarea id="certificate-remarks" rows={3} {...register("remarks")} />
      </FormField>
      <p className="text-sm text-muted-foreground">{t("issueHint")}</p>
    </FormSheet>
  )
}
