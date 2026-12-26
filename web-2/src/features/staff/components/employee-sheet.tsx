"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type {
  CreateEmployeeDtoEmploymentType as EmploymentType,
  CreateEmployeeDtoGender as EmployeeGender,
  Employee,
} from "~/api/generated/model"
import { useDepartmentFindAll } from "~/api/generated/tenant-departments"
import { useDesignationFindAll } from "~/api/generated/tenant-designations"
import {
  employeeCreate,
  employeeUpdate,
} from "~/api/generated/tenant-employees"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  EMPLOYEE_STATUSES,
  employeeSchema,
  EMPLOYMENT_TYPES,
  GENDERS,
  type EmployeeForm,
} from "../schemas"

const formValues = (employee: Employee | null): EmployeeForm => ({
  firstName: employee?.firstName ?? "",
  lastName: employee?.lastName ?? "",
  nameBn: employee?.nameBn ?? "",
  employeeNumber: employee?.employeeNumber ?? "",
  email: employee?.email ?? "",
  phone: employee?.phone ?? "",
  nid: employee?.nid ?? "",
  gender: (employee?.gender as EmployeeForm["gender"]) ?? "",
  dob: employee?.dob ?? "",
  joiningDate: employee?.joiningDate ?? "",
  qualification: employee?.qualification ?? "",
  address: employee?.address ?? "",
  status: (employee?.status as EmployeeForm["status"]) ?? "active",
  employmentType:
    (employee?.employmentType as EmployeeForm["employmentType"]) ?? "",
  departmentId: employee?.departmentId ?? "",
  designationId: employee?.designationId ?? "",
})

/** Optional text: sent when filled; on edit, an emptied field is cleared. */
const text = (value: string, editing: boolean) =>
  value ? value : editing ? null : undefined

/**
 * Adds a staff member, or edits `employee` when one is given. The staff
 * number comes from the school's numbering pattern when left empty.
 */
export function EmployeeSheet({
  open,
  onOpenChange,
  employee,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  employee: Employee | null
  /** After adding, e.g. to open the new profile. */
  onCreated?: (employee: Employee) => void
}) {
  const t = useTranslations("staff.directory")
  const queryClient = useQueryClient()
  const editing = employee !== null
  // The NID is shown and sent only by those who may read it: anyone else
  // never sees it, and saving must not clear it.
  const canNid = allows(usePermissions(), {
    permission: "employees:read_sensitive",
  })

  const departments = useDepartmentFindAll(
    { limit: 100 },
    { query: { enabled: open } }
  )
  const designations = useDesignationFindAll(
    { limit: 100 },
    { query: { enabled: open } }
  )
  // Ones switched off aren't offered, but a record keeps its own.
  const offered = <T extends { id: string; isActive: boolean }>(
    items: T[] | undefined,
    current: string | null | undefined
  ) => (items ?? []).filter((item) => item.isActive || item.id === current)

  const sheet = useMutationForm({
    schema: employeeSchema,
    defaultValues: formValues(employee),
    submit: (values) => {
      const body = {
        firstName: values.firstName,
        lastName: values.lastName,
        status: values.status,
        nameBn: text(values.nameBn, editing),
        email: text(values.email, editing),
        phone: text(values.phone, editing),
        ...(canNid && { nid: text(values.nid, editing) }),
        gender: text(values.gender, editing) as EmployeeGender | null,
        dob: text(values.dob, editing),
        joiningDate: text(values.joiningDate, editing),
        qualification: text(values.qualification, editing),
        address: text(values.address, editing),
        employmentType: text(
          values.employmentType,
          editing
        ) as EmploymentType | null,
        departmentId: text(values.departmentId, editing),
        designationId: text(values.designationId, editing),
        ...(values.employeeNumber && { employeeNumber: values.employeeNumber }),
      }
      return employee ? employeeUpdate(employee.id, body) : employeeCreate(body)
    },
    messages: {
      EMPLOYEE_NUMBER_TAKEN: t("numberTaken"),
      INVALID_NUMBERING_PATTERN: t("numberingBroken"),
      EMPLOYEE_NUMBER_EXHAUSTED: t("numberingBroken"),
    },
    onSuccess: async (saved) => {
      await invalidateApi(queryClient, "/api/employees")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
      if (!editing && saved) onCreated?.(saved as Employee)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(employee))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee])

  const { register, control } = sheet.form
  const field = (name: keyof EmployeeForm) => ({
    ...register(name),
    ...ariaFor(`employee-${name}`, sheet.errorOf(name)),
  })
  const input = (
    name: keyof EmployeeForm,
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => (
    <FormField
      id={`employee-${name}`}
      label={label}
      error={sheet.errorOf(name)}
    >
      <Input
        id={`employee-${name}`}
        autoComplete="off"
        {...props}
        {...field(name)}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing ? t("editTitle", { name: employee.fullName }) : t("addTitle")
      }
      description={t("formDescription")}
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      <div className="grid grid-cols-2 gap-4">
        {input("firstName", t("firstName"))}
        {input("lastName", t("lastName"))}
      </div>
      {input("nameBn", t("nameBnOptional"), { lang: "bn" })}
      <div className="grid grid-cols-2 gap-4">
        <FormField id="employee-designationId" label={t("designation")}>
          <FormSelect
            id="employee-designationId"
            control={control}
            name="designationId"
          >
            <NativeSelectOption value="">{t("noneOption")}</NativeSelectOption>
            {offered(designations.data?.items, employee?.designationId).map(
              (d) => (
                <NativeSelectOption key={d.id} value={d.id}>
                  {d.title}
                </NativeSelectOption>
              )
            )}
          </FormSelect>
        </FormField>
        <FormField id="employee-departmentId" label={t("department")}>
          <FormSelect
            id="employee-departmentId"
            control={control}
            name="departmentId"
          >
            <NativeSelectOption value="">{t("noneOption")}</NativeSelectOption>
            {offered(departments.data?.items, employee?.departmentId).map(
              (d) => (
                <NativeSelectOption key={d.id} value={d.id}>
                  {d.name}
                </NativeSelectOption>
              )
            )}
          </FormSelect>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("phone", t("phoneOptional"), {
          type: "tel",
          inputMode: "tel",
          autoComplete: "off",
        })}
        {input("email", t("emailOptional"), { type: "email" })}
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">{t("contactHint")}</p>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="employee-status" label={t("status")}>
          <NativeSelect id="employee-status" {...register("status")}>
            {EMPLOYEE_STATUSES.map((status) => (
              <NativeSelectOption key={status} value={status}>
                {t(`statuses.${status}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="employee-employmentType" label={t("employmentType")}>
          <NativeSelect
            id="employee-employmentType"
            {...register("employmentType")}
          >
            <NativeSelectOption value="">{t("notSet")}</NativeSelectOption>
            {EMPLOYMENT_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(`employmentTypes.${type}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("employeeNumber", t("numberOptional"))}
        {input("joiningDate", t("joinedOptional"), { type: "date" })}
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">{t("numberHint")}</p>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="employee-gender" label={t("genderOptional")}>
          <NativeSelect id="employee-gender" {...register("gender")}>
            <NativeSelectOption value="">{t("notSet")}</NativeSelectOption>
            {GENDERS.map((gender) => (
              <NativeSelectOption key={gender} value={gender}>
                {t(`genders.${gender}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        {input("dob", t("dobOptional"), { type: "date" })}
      </div>
      {input("qualification", t("qualificationOptional"))}
      {canNid && input("nid", t("nidOptional"), { inputMode: "numeric" })}
      <FormField id="employee-address" label={t("addressOptional")}>
        <Textarea id="employee-address" rows={2} {...register("address")} />
      </FormField>
    </FormSheet>
  )
}
