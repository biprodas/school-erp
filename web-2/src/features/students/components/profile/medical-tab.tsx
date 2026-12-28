"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState, type ReactNode } from "react"

import type {
  StudentMedicalRecord,
  UpsertStudentMedicalRecordDto,
} from "~/api/generated/model"
import {
  studentMedicalRecordRemove,
  studentMedicalRecordUpsert,
  useStudentMedicalRecordGet,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { canAny, can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { medicalSchema, type MedicalForm } from "../../profile-schemas"
import { DetailList, Panel, TabState } from "./profile-bits"

const LONG_FIELDS = [
  "allergies",
  "medicalConditions",
  "medications",
  "vaccinations",
  "disabilities",
  "insuranceInfo",
] as const

/**
 * The student's health record. It is fetched only when this tab opens:
 * the API audits every read of it (`student_medical.viewed`).
 */
export function MedicalTab({
  studentId,
  recorded,
}: {
  studentId: string
  /** From the overview: whether there is a record to read at all. */
  recorded: boolean
}) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const query = useStudentMedicalRecordGet(studentId, {
    query: { enabled: recorded },
  })
  const record = recorded ? (query.data ?? null) : null
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const remove = useMutation({
    mutationFn: () => studentMedicalRecordRemove(studentId),
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      setDeleting(false)
      toast.add({ title: t("medicalDeleted"), type: "success", timeout: 4000 })
    },
  })

  const canWrite = canAny(permissions, [
    "student_medical:create",
    "student_medical:update",
  ])
  const measure = (value: number | null, unit: "cm" | "kg") =>
    value === null ? null : t(unit, { value: f.number(Number(value)) })

  const items: [string, ReactNode][] = record
    ? [
        [t("height"), measure(record.heightCm, "cm")],
        [t("weight"), measure(record.weightKg, "kg")],
        ...LONG_FIELDS.map(
          (field) =>
            [
              t(`medical.${field}`),
              record[field] && (
                <span className="whitespace-pre-line">{record[field]}</span>
              ),
            ] as [string, ReactNode]
        ),
        [t("medical.doctorName"), record.doctorName],
        [t("medical.doctorPhone"), record.doctorPhone],
      ]
    : []

  return (
    <Panel
      id="medical-heading"
      title={t("tabs.medical")}
      actions={
        <div className="flex gap-2">
          {canWrite && !(recorded && query.isPending) && (
            <Button size="sm" onClick={() => setEditing(true)}>
              {record ? t("edit") : t("addMedical")}
            </Button>
          )}
          {record && can(permissions, "student_medical:delete") && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                remove.reset()
                setDeleting(true)
              }}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      }
    >
      {recorded ? (
        <>
          <TabState query={query} empty={!query.isPending && !record}>
            {t("noMedical")}
          </TabState>
          {record && <DetailList items={items} />}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("noMedical")}</p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {t("medicalAudited")}
      </p>

      <MedicalSheet
        open={editing}
        onOpenChange={setEditing}
        studentId={studentId}
        record={record}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteMedicalTitle")}
        description={t("deleteMedicalDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => remove.mutate()}
      />
    </Panel>
  )
}

const asText = (value: number | string | null | undefined) =>
  value === null || value === undefined ? "" : String(value)

function MedicalSheet({
  open,
  onOpenChange,
  studentId,
  record,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  record: StudentMedicalRecord | null
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const editing = record !== null
  const values = (): MedicalForm => ({
    heightCm: asText(record?.heightCm),
    weightKg: asText(record?.weightKg),
    allergies: asText(record?.allergies),
    medicalConditions: asText(record?.medicalConditions),
    medications: asText(record?.medications),
    vaccinations: asText(record?.vaccinations),
    disabilities: asText(record?.disabilities),
    doctorName: asText(record?.doctorName),
    doctorPhone: asText(record?.doctorPhone),
    insuranceInfo: asText(record?.insuranceInfo),
  })

  const sheet = useMutationForm({
    schema: medicalSchema,
    defaultValues: values(),
    submit: (form) => {
      // An emptied field is cleared on edit (null), left out on create.
      const clear = editing ? null : undefined
      const text = (value: string) => value || clear
      const amount = (value: string) => (value ? Number(value) : clear)
      const body = {
        heightCm: amount(form.heightCm),
        weightKg: amount(form.weightKg),
        allergies: text(form.allergies),
        medicalConditions: text(form.medicalConditions),
        medications: text(form.medications),
        vaccinations: text(form.vaccinations),
        disabilities: text(form.disabilities),
        doctorName: text(form.doctorName),
        doctorPhone: text(form.doctorPhone),
        insuranceInfo: text(form.insuranceInfo),
      } as UpsertStudentMedicalRecordDto
      return studentMedicalRecordUpsert(studentId, body)
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({ title: t("medicalSaved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(values())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record])

  const { register } = sheet.form
  const short = (
    name: "heightCm" | "weightKg" | "doctorName" | "doctorPhone",
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => (
    <FormField id={`medical-${name}`} label={label} error={sheet.errorOf(name)}>
      <Input
        id={`medical-${name}`}
        autoComplete="off"
        {...props}
        {...register(name)}
        {...ariaFor(`medical-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t("editMedical") : t("addMedical")}
      description={t("medicalFormDescription")}
      form={sheet}
      submitLabel={t("save")}
    >
      <div className="grid grid-cols-2 gap-4">
        {short("heightCm", t("heightCm"), { inputMode: "decimal" })}
        {short("weightKg", t("weightKg"), { inputMode: "decimal" })}
      </div>
      {LONG_FIELDS.map((name) => (
        <FormField
          key={name}
          id={`medical-${name}`}
          label={t(`medical.${name}`)}
        >
          <Textarea id={`medical-${name}`} rows={2} {...register(name)} />
        </FormField>
      ))}
      <div className="grid grid-cols-2 gap-4">
        {short("doctorName", t("medical.doctorName"))}
        {short("doctorPhone", t("medical.doctorPhone"), {
          type: "tel",
          inputMode: "tel",
        })}
      </div>
    </FormSheet>
  )
}
