"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { DownloadIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type {
  CreateStudentDocumentBodyDtoDocumentType as DocumentType,
  StudentDocument,
} from "~/api/generated/model"
import {
  studentDocumentCreate,
  studentDocumentDownload,
  studentDocumentRemove,
  studentDocumentVerify,
  useStudentDocumentList,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { FileDrop } from "~/components/file-drop"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { isStatus, StatusBadge } from "~/components/status-badge"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  DOCUMENT_TYPES,
  documentSchema,
  type DocumentForm,
} from "../../profile-schemas"
import { Panel, TabState } from "./profile-bits"

const EMPTY: DocumentForm = {
  documentType: "birth_certificate",
  title: "",
  issueDate: "",
  expiryDate: "",
}

/**
 * The student's documents: upload, download, check (verify or reject
 * with a note) and delete. Deleting keeps the file for the history.
 */
export function DocumentsTab({ studentId }: { studentId: string }) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const query = useStudentDocumentList(studentId)
  const documents = query.data ?? []

  const [adding, setAdding] = useState(false)
  const [rejecting, setRejecting] = useState<StudentDocument | null>(null)
  const [deleting, setDeleting] = useState<StudentDocument | null>(null)

  const refresh = () => invalidateApi(queryClient, `/api/students/${studentId}`)
  const failed = (error: unknown) =>
    toast.add({
      title: ta(apiErrorMessage(error)),
      type: "error",
      timeout: 6000,
    })

  const download = useMutation({
    mutationFn: (documentId: string) =>
      studentDocumentDownload(studentId, documentId),
    onSuccess: ({ url }) => window.open(url, "_blank", "noopener"),
    onError: failed,
  })
  const verify = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      studentDocumentVerify(studentId, id, {
        status: note === undefined ? "verified" : "rejected",
        note,
      }),
    onSuccess: async (_, { note }) => {
      await refresh()
      setRejecting(null)
      toast.add({
        title:
          note === undefined ? t("documentVerified") : t("documentRejected"),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const remove = useMutation({
    mutationFn: (documentId: string) =>
      studentDocumentRemove(studentId, documentId),
    onSuccess: async () => {
      await refresh()
      setDeleting(null)
      toast.add({ title: t("documentDeleted"), type: "success", timeout: 4000 })
    },
  })

  const canCheck = can(permissions, "student_documents:update")

  return (
    <Panel
      id="documents-heading"
      title={t("tabs.documents")}
      actions={
        can(permissions, "student_documents:create") && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden />
            {t("addDocument")}
          </Button>
        )
      }
    >
      <TabState query={query} empty={documents.length === 0}>
        {t("noDocuments")}
      </TabState>
      {documents.length > 0 && (
        <ul className="divide-y">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium">
                  {doc.title || t(`documentTypes.${doc.documentType}`)}
                </p>
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {doc.title && (
                    <span>{t(`documentTypes.${doc.documentType}`)}</span>
                  )}
                  {doc.expiryDate && (
                    <span>
                      {t("expires", { date: f.date(doc.expiryDate) })}
                    </span>
                  )}
                  {isStatus(doc.verificationStatus) && (
                    <StatusBadge status={doc.verificationStatus} />
                  )}
                </p>
                {doc.verificationNote && (
                  <p className="text-sm">{doc.verificationNote}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {doc.fileId && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={download.isPending}
                    onClick={() => download.mutate(doc.id)}
                    aria-label={t("downloadDocument", {
                      name: doc.title || t(`documentTypes.${doc.documentType}`),
                    })}
                  >
                    <DownloadIcon aria-hidden />
                    {t("download")}
                  </Button>
                )}
                {canCheck && doc.verificationStatus !== "verified" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={verify.isPending}
                    onClick={() => verify.mutate({ id: doc.id })}
                  >
                    {t("verify")}
                  </Button>
                )}
                {canCheck && doc.verificationStatus === "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      verify.reset()
                      setRejecting(doc)
                    }}
                  >
                    {t("reject")}
                  </Button>
                )}
                {can(permissions, "student_documents:delete") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => {
                      remove.reset()
                      setDeleting(doc)
                    }}
                  >
                    {t("delete")}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <DocumentSheet
        open={adding}
        onOpenChange={setAdding}
        studentId={studentId}
      />
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={t("rejectTitle")}
        description={t("rejectDescription")}
        confirmLabel={t("reject")}
        reason={{ label: t("rejectReason") }}
        pending={verify.isPending}
        error={verify.error ? ta(apiErrorMessage(verify.error)) : null}
        onConfirm={(note) => {
          if (rejecting) verify.mutate({ id: rejecting.id, note })
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteDocumentTitle")}
        description={t("deleteDocumentDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
        }}
      />
    </Panel>
  )
}

/** Uploads a document: the file, its type and optional dates. */
function DocumentSheet({
  open,
  onOpenChange,
  studentId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [fileMissing, setFileMissing] = useState(false)

  const sheet = useMutationForm({
    schema: documentSchema,
    defaultValues: EMPTY,
    submit: (values) => {
      // The form can't hold the file; it is checked before this runs.
      if (!file) return Promise.reject(new Error("no file"))
      return studentDocumentCreate(studentId, {
        file,
        documentType: values.documentType as DocumentType,
        title: values.title || undefined,
        issueDate: values.issueDate || undefined,
        expiryDate: values.expiryDate || undefined,
      })
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({ title: t("documentAdded"), type: "success", timeout: 4000 })
      setFile(null)
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register } = sheet.form
  // The file lives outside the form: it counts as a change, and is let go
  // with the rest when the sheet is cancelled.
  const form = {
    ...sheet,
    isDirty: sheet.isDirty || file !== null,
    discard: () => {
      sheet.discard()
      setFile(null)
      setFileMissing(false)
    },
    onSubmit: (event: React.FormEvent<HTMLFormElement>) => {
      if (!file) {
        event.preventDefault()
        setFileMissing(true)
        return
      }
      sheet.onSubmit(event)
    },
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("addDocument")}
      description={t("documentFormDescription")}
      form={form}
      submitLabel={t("upload")}
    >
      <FormField id="document-type" label={t("documentType")}>
        <NativeSelect id="document-type" {...register("documentType")}>
          {DOCUMENT_TYPES.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {t(`documentTypes.${type}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        id="document-title"
        label={t("titleOptional")}
        error={sheet.errorOf("title")}
      >
        <Input
          id="document-title"
          autoComplete="off"
          {...register("title")}
          {...ariaFor("document-title", sheet.errorOf("title"))}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="document-issueDate"
          label={t("issueDateOptional")}
          error={sheet.errorOf("issueDate")}
        >
          <Input
            id="document-issueDate"
            type="date"
            {...register("issueDate")}
          />
        </FormField>
        <FormField
          id="document-expiryDate"
          label={t("expiryDateOptional")}
          error={sheet.errorOf("expiryDate")}
        >
          <Input
            id="document-expiryDate"
            type="date"
            {...register("expiryDate")}
          />
        </FormField>
      </div>
      <div className="flex flex-col gap-1.5">
        <FileDrop
          purpose="student_document"
          label={file ? t("fileChosen", { name: file.name }) : t("chooseFile")}
          onFile={(chosen) => {
            setFile(chosen)
            setFileMissing(false)
          }}
          disabled={sheet.pending}
          error={fileMissing ? t("fileRequired") : null}
        />
      </div>
    </FormSheet>
  )
}
