"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type { StudentEmergencyContact } from "~/api/generated/model"
import {
  studentEmergencyContactCreate,
  studentEmergencyContactRemove,
  studentEmergencyContactUpdate,
  useStudentEmergencyContactList,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  contactSchema,
  optional,
  type ContactForm,
} from "../../profile-schemas"
import { Panel, TabState } from "./profile-bits"

/**
 * People to call when the guardians can't be reached, in the order the
 * API keeps them (priority). Guardians marked for emergencies are on the
 * Guardians tab.
 */
export function ContactsTab({ studentId }: { studentId: string }) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const query = useStudentEmergencyContactList(studentId)
  const contacts = query.data ?? []

  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<StudentEmergencyContact | null>(null)
  const [deleting, setDeleting] = useState<StudentEmergencyContact | null>(null)

  const remove = useMutation({
    mutationFn: (contactId: string) =>
      studentEmergencyContactRemove(studentId, contactId),
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      setDeleting(null)
      toast.add({ title: t("contactDeleted"), type: "success", timeout: 4000 })
    },
  })

  return (
    <Panel
      id="contacts-heading"
      title={t("tabs.contacts")}
      actions={
        can(permissions, "students:create") && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <PlusIcon aria-hidden />
            {t("addContact")}
          </Button>
        )
      }
    >
      <TabState query={query} empty={contacts.length === 0}>
        {t("noContacts")}
      </TabState>
      {contacts.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {contacts.map((contact) => (
            <li
              key={contact.id}
              className="flex flex-col gap-1 rounded-lg border p-3"
            >
              <p className="font-medium">{contact.name}</p>
              {contact.relation && (
                <p className="text-sm text-muted-foreground">
                  {contact.relation}
                </p>
              )}
              {[contact.phone, contact.alternatePhone]
                .filter((phone): phone is string => !!phone)
                .map((phone) => (
                  <a
                    key={phone}
                    href={`tel:${phone}`}
                    className="text-sm underline-offset-4 hover:underline"
                  >
                    {phone}
                  </a>
                ))}
              <div className="mt-1 flex gap-2">
                {can(permissions, "students:update") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(contact)}
                  >
                    {t("edit")}
                  </Button>
                )}
                {can(permissions, "students:delete") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => {
                      remove.reset()
                      setDeleting(contact)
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

      <ContactSheet
        open={adding || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAdding(false)
            setEditing(null)
          }
        }}
        studentId={studentId}
        contact={editing}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteContactTitle", { name: deleting?.name ?? "" })}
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

function ContactSheet({
  open,
  onOpenChange,
  studentId,
  contact,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  contact: StudentEmergencyContact | null
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const editing = contact !== null
  const values = (): ContactForm => ({
    name: contact?.name ?? "",
    relation: contact?.relation ?? "",
    phone: contact?.phone ?? "",
    alternatePhone: contact?.alternatePhone ?? "",
  })

  const sheet = useMutationForm({
    schema: contactSchema,
    defaultValues: values(),
    submit: (form) => {
      const body = {
        name: form.name,
        phone: form.phone,
        // The API types these as strings; it accepts null to clear them.
        relation: optional(form.relation, editing) as string | undefined,
        alternatePhone: optional(form.alternatePhone, editing) as
          string | undefined,
      }
      return contact
        ? studentEmergencyContactUpdate(studentId, contact.id, body)
        : studentEmergencyContactCreate(studentId, body)
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({
        title: editing ? t("contactSaved") : t("contactAdded"),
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
  }, [open, contact])

  const { register } = sheet.form
  const input = (
    name: keyof ContactForm,
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => (
    <FormField id={`contact-${name}`} label={label} error={sheet.errorOf(name)}>
      <Input
        id={`contact-${name}`}
        autoComplete="off"
        {...props}
        {...register(name)}
        {...ariaFor(`contact-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t("editContact") : t("addContact")}
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      {input("name", t("contactName"))}
      {input("relation", t("relationOptional"))}
      <div className="grid grid-cols-2 gap-4">
        {input("phone", t("phone"), { type: "tel", inputMode: "tel" })}
        {input("alternatePhone", t("alternatePhoneOptional"), {
          type: "tel",
          inputMode: "tel",
        })}
      </div>
    </FormSheet>
  )
}
