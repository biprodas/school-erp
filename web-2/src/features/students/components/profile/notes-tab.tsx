"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type {
  CreateStudentNoteDtoNoteType as NoteType,
  StudentNote,
} from "~/api/generated/model"
import {
  studentNoteCreate,
  studentNoteRemove,
  studentNoteUpdate,
  useStudentNoteList,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  NOTE_TYPES,
  noteSchema,
  SENSITIVE_NOTE_TYPES,
  type NoteForm,
} from "../../profile-schemas"
import { Panel, TabState } from "./profile-bits"

const isSensitive = (type: string) =>
  (SENSITIVE_NOTE_TYPES as readonly string[]).includes(type)

/**
 * Notes on the student. Health, disciplinary and counselling notes are
 * listed and offered only to holders of `student_notes:read_sensitive`;
 * the API leaves them out for everyone else, and audits reading them.
 */
export function NotesTab({ studentId }: { studentId: string }) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const query = useStudentNoteList(studentId)
  const notes = query.data ?? []

  const [editing, setEditing] = useState<StudentNote | null>(null)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<StudentNote | null>(null)

  const remove = useMutation({
    mutationFn: (noteId: string) => studentNoteRemove(studentId, noteId),
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      setDeleting(null)
      toast.add({ title: t("noteDeleted"), type: "success", timeout: 4000 })
    },
  })

  const canEdit = can(permissions, "student_notes:update")
  const canDelete = can(permissions, "student_notes:delete")

  return (
    <Panel
      id="notes-heading"
      title={t("tabs.notes")}
      actions={
        can(permissions, "student_notes:create") && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden />
            {t("addNote")}
          </Button>
        )
      }
    >
      <TabState query={query} empty={notes.length === 0}>
        {t("noNotes")}
      </TabState>
      {notes.length > 0 && (
        <ul className="divide-y">
          {notes.map((note) => (
            <li key={note.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge
                    variant={
                      isSensitive(note.noteType) ? "destructive" : "secondary"
                    }
                  >
                    {t(`noteTypes.${note.noteType}`)}
                  </Badge>
                  <span className="text-muted-foreground">
                    {f.dateTime(note.createdAt)}
                  </span>
                </p>
                <div className="flex gap-2">
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(note)}
                    >
                      {t("edit")}
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => {
                        remove.reset()
                        setDeleting(note)
                      }}
                    >
                      {t("delete")}
                    </Button>
                  )}
                </div>
              </div>
              <p className="whitespace-pre-line">{note.note}</p>
            </li>
          ))}
        </ul>
      )}

      <NoteSheet
        open={adding || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAdding(false)
            setEditing(null)
          }
        }}
        studentId={studentId}
        note={editing}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteNoteTitle")}
        description={t("deleteNoteDescription")}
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

function NoteSheet({
  open,
  onOpenChange,
  studentId,
  note,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  note: StudentNote | null
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const sensitive = can(usePermissions(), "student_notes:read_sensitive")
  const types = NOTE_TYPES.filter((type) => sensitive || !isSensitive(type))
  const values = (): NoteForm => ({
    noteType: (note?.noteType as NoteForm["noteType"]) ?? "general",
    note: note?.note ?? "",
  })

  const sheet = useMutationForm({
    schema: noteSchema,
    defaultValues: values(),
    submit: (form) => {
      const body = { noteType: form.noteType as NoteType, note: form.note }
      return note
        ? studentNoteUpdate(studentId, note.id, body)
        : studentNoteCreate(studentId, body)
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({
        title: note ? t("noteSaved") : t("noteAdded"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(values())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, note])

  const { register } = sheet.form

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={note ? t("editNote") : t("addNote")}
      description={sensitive ? t("noteFormSensitive") : undefined}
      form={sheet}
      submitLabel={note ? t("save") : t("add")}
    >
      <FormField id="note-type" label={t("noteType")}>
        <NativeSelect id="note-type" {...register("noteType")}>
          {types.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {t(`noteTypes.${type}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="note-text" label={t("note")} error={sheet.errorOf("note")}>
        <Textarea
          id="note-text"
          rows={6}
          {...register("note")}
          {...ariaFor("note-text", sheet.errorOf("note"))}
        />
      </FormField>
    </FormSheet>
  )
}
