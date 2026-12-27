"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type { Student, UpdateStudentDto } from "~/api/generated/model"
import { studentUpdate } from "~/api/generated/tenant-students"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  optional,
  studentSchema,
  type StudentForm,
} from "../../profile-schemas"
import { ADMISSION_TYPES, BLOOD_GROUPS, GENDERS } from "../../schemas"

const formValues = (student: Student): StudentForm => ({
  firstName: student.firstName,
  middleName: student.middleName ?? "",
  lastName: student.lastName,
  nameBn: student.nameBn ?? "",
  gender: (student.gender as StudentForm["gender"]) ?? "",
  dob: student.dob ?? "",
  religion: student.religion ?? "",
  nationality: student.nationality ?? "",
  birthRegNo: student.birthRegNo ?? "",
  bloodGroup: (student.bloodGroup as StudentForm["bloodGroup"]) ?? "",
  previousSchool: student.previousSchool ?? "",
  email: student.email ?? "",
  phone: student.phone ?? "",
  address: student.address ?? "",
  admissionDate: student.admissionDate ?? "",
  admissionType: (student.admissionType as StudentForm["admissionType"]) ?? "",
})

/**
 * Edits the student's own details. The class, status and photo change
 * elsewhere (enrollments, the status dialog, the overview's photo panel).
 */
export function StudentSheet({
  open,
  onOpenChange,
  student,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  student: Student
}) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("students.admit")
  const ts = useTranslations("students")
  const queryClient = useQueryClient()

  const sheet = useMutationForm({
    schema: studentSchema,
    defaultValues: formValues(student),
    submit: (values) => {
      const text = (value: string) => optional(value, true)
      // The API takes null to clear an optional field.
      const body = {
        firstName: values.firstName,
        lastName: values.lastName,
        middleName: text(values.middleName),
        nameBn: text(values.nameBn),
        gender: text(values.gender),
        dob: text(values.dob),
        religion: text(values.religion),
        nationality: text(values.nationality),
        birthRegNo: text(values.birthRegNo),
        bloodGroup: text(values.bloodGroup),
        previousSchool: text(values.previousSchool),
        email: text(values.email),
        phone: text(values.phone),
        address: text(values.address),
        admissionDate: text(values.admissionDate),
        admissionType: text(values.admissionType),
      } as UpdateStudentDto
      return studentUpdate(student.id, body)
    },
    messages: {
      INVALID_PHONE: ta("errors.phone"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/students")
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(student))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, student])

  const { register } = sheet.form
  const input = (
    name: keyof StudentForm,
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => (
    <FormField id={`student-${name}`} label={label} error={sheet.errorOf(name)}>
      <Input
        id={`student-${name}`}
        autoComplete="off"
        {...props}
        {...register(name)}
        {...ariaFor(`student-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )
  const select = <O extends string>(
    name: "gender" | "bloodGroup" | "admissionType",
    label: string,
    options: readonly O[],
    optionLabel: (value: O) => string
  ) => (
    <FormField id={`student-${name}`} label={label}>
      <NativeSelect id={`student-${name}`} {...register(name)}>
        <NativeSelectOption value="">{ta("notSet")}</NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {optionLabel(option)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editTitle", { name: student.fullName })}
      form={sheet}
      submitLabel={t("save")}
    >
      <div className="grid grid-cols-2 gap-4">
        {input("firstName", ta("firstName"))}
        {input("lastName", ta("lastName"))}
      </div>
      {input("middleName", t("middleNameOptional"))}
      {input("nameBn", ta("nameBnOptional"), { lang: "bn" })}
      <div className="grid grid-cols-2 gap-4">
        {select("gender", ta("genderOptional"), GENDERS, (g) =>
          ts(`genders.${g}`)
        )}
        {input("dob", ta("dobOptional"), { type: "date" })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {select("bloodGroup", ta("bloodGroupOptional"), BLOOD_GROUPS, (b) => b)}
        {input("religion", ta("religionOptional"))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("nationality", t("nationalityOptional"))}
        {input("birthRegNo", ta("birthRegOptional"), { inputMode: "numeric" })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("phone", ta("phoneOptional"), { type: "tel", inputMode: "tel" })}
        {input("email", ta("emailOptional"), { type: "email" })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("admissionDate", ta("admissionDateOptional"), { type: "date" })}
        {select(
          "admissionType",
          ta("admissionTypeOptional"),
          ADMISSION_TYPES,
          (type) => ta(`admissionTypes.${type}`)
        )}
      </div>
      {input("previousSchool", ta("previousSchoolOptional"))}
      <FormField id="student-address" label={ta("addressOptional")}>
        <Textarea id="student-address" rows={2} {...register("address")} />
      </FormField>
    </FormSheet>
  )
}
