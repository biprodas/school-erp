"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { useWatch } from "react-hook-form"

import type {
  CreateStudentAddressDtoAddressType as AddressType,
  StudentAddress,
} from "~/api/generated/model"
import {
  useGeoDistricts,
  useGeoDivisions,
  useGeoUpazilas,
} from "~/api/generated/public-geo"
import {
  studentAddressCreate,
  studentAddressRemove,
  studentAddressUpdate,
  useStudentAddressList,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  ADDRESS_TYPES,
  addressSchema,
  optional,
  type AddressForm,
} from "../../profile-schemas"
import { Panel, TabState } from "./profile-bits"

/** A geo unit's name in the viewer's language. */
function useUnitName() {
  const bn = useLocale() === "bn"
  return (unit?: { name: string; nameBn: string } | null) =>
    unit ? (bn ? unit.nameBn : unit.name) : null
}

/** The present and permanent address, one of each at most. */
export function AddressesTab({ studentId }: { studentId: string }) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const unitName = useUnitName()
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const query = useStudentAddressList(studentId)
  const addresses = query.data ?? []
  const missing = ADDRESS_TYPES.filter(
    (type) => !addresses.some((a) => a.addressType === type)
  )

  const [adding, setAdding] = useState<AddressType | null>(null)
  const [editing, setEditing] = useState<StudentAddress | null>(null)
  const [deleting, setDeleting] = useState<StudentAddress | null>(null)

  const remove = useMutation({
    mutationFn: (addressId: string) =>
      studentAddressRemove(studentId, addressId),
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      setDeleting(null)
      toast.add({ title: t("addressDeleted"), type: "success", timeout: 4000 })
    },
  })

  return (
    <Panel
      id="addresses-heading"
      title={t("tabs.addresses")}
      actions={
        can(permissions, "students:create") &&
        !query.isPending &&
        missing.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {missing.map((type) => (
              <Button key={type} size="sm" onClick={() => setAdding(type)}>
                <PlusIcon aria-hidden />
                {t(`addAddress.${type}`)}
              </Button>
            ))}
          </div>
        )
      }
    >
      <TabState query={query} empty={addresses.length === 0}>
        {t("noAddresses")}
      </TabState>
      {addresses.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {addresses.map((address) => (
            <li
              key={address.id}
              className="flex flex-col gap-1 rounded-lg border p-3"
            >
              <p className="font-medium">
                {t(`addressTypes.${address.addressType}`)}
              </p>
              <address className="text-sm not-italic">
                {[
                  address.addressLine1,
                  address.addressLine2,
                  address.city,
                  unitName(address.upazila),
                  unitName(address.geoDistrict) ?? address.district,
                  unitName(address.division),
                  address.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </address>
              <div className="mt-1 flex gap-2">
                {can(permissions, "students:update") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(address)}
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
                      setDeleting(address)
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

      <AddressSheet
        open={adding !== null || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAdding(null)
            setEditing(null)
          }
        }}
        studentId={studentId}
        address={editing}
        addressType={editing?.addressType ?? adding ?? "present"}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteAddressTitle", {
          type: deleting ? t(`addressTypes.${deleting.addressType}`) : "",
        })}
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

const asId = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : String(value)
const toId = (value: string) => (value ? Number(value) : null)

/**
 * Adds or edits one address. Division, district and upazila are picked in
 * turn; changing one clears the units below it.
 */
function AddressSheet({
  open,
  onOpenChange,
  studentId,
  address,
  addressType,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  address: StudentAddress | null
  addressType: AddressType
}) {
  const t = useTranslations("students.profile")
  const unitName = useUnitName()
  const queryClient = useQueryClient()
  const editing = address !== null
  const values = (): AddressForm => ({
    addressType,
    addressLine1: address?.addressLine1 ?? "",
    addressLine2: address?.addressLine2 ?? "",
    divisionId: asId(address?.divisionId),
    districtId: asId(address?.districtId),
    upazilaId: asId(address?.upazilaId),
    city: address?.city ?? "",
    postalCode: address?.postalCode ?? "",
  })

  const sheet = useMutationForm({
    schema: addressSchema,
    defaultValues: values(),
    submit: (form) => {
      const text = (value: string) =>
        optional(value, editing) as string | undefined
      const body = {
        addressType: form.addressType as AddressType,
        addressLine1: form.addressLine1,
        addressLine2: text(form.addressLine2),
        city: text(form.city),
        postalCode: text(form.postalCode),
        divisionId: toId(form.divisionId),
        districtId: toId(form.districtId),
        upazilaId: toId(form.upazilaId),
      }
      return address
        ? studentAddressUpdate(studentId, address.id, body)
        : studentAddressCreate(studentId, body)
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({
        title: editing ? t("addressSaved") : t("addressAdded"),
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
  }, [open, address, addressType])

  const { register, control, setValue } = sheet.form
  const [divisionId, districtId, upazilaId] = useWatch({
    control,
    name: ["divisionId", "districtId", "upazilaId"],
  })
  const divisions = useGeoDivisions({ query: { enabled: open } })
  const districts = useGeoDistricts(Number(divisionId), {
    query: { enabled: open && !!divisionId },
  })
  const upazilas = useGeoUpazilas(Number(districtId), {
    query: { enabled: open && !!districtId },
  })

  // A unit that isn't under the chosen parent (the parent changed) goes.
  useEffect(() => {
    const ids = districts.data?.map((d) => String(d.id))
    if (districtId && (!divisionId || (ids && !ids.includes(districtId)))) {
      setValue("districtId", "", { shouldDirty: true })
    }
  }, [divisionId, districtId, districts.data, setValue])
  useEffect(() => {
    const ids = upazilas.data?.map((u) => String(u.id))
    if (upazilaId && (!districtId || (ids && !ids.includes(upazilaId)))) {
      setValue("upazilaId", "", { shouldDirty: true })
    }
  }, [districtId, upazilaId, upazilas.data, setValue])

  const input = (
    name: "addressLine1" | "addressLine2" | "city" | "postalCode",
    label: string
  ) => (
    <FormField id={`address-${name}`} label={label} error={sheet.errorOf(name)}>
      <Input
        id={`address-${name}`}
        autoComplete="off"
        {...register(name)}
        {...ariaFor(`address-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing
          ? t("editAddress", { type: t(`addressTypes.${addressType}`) })
          : t(`addAddress.${addressType}`)
      }
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      {input("addressLine1", t("addressLine1"))}
      {input("addressLine2", t("addressLine2Optional"))}
      <FormField id="address-divisionId" label={t("divisionOptional")}>
        <FormSelect id="address-divisionId" control={control} name="divisionId">
          <NativeSelectOption value="">{t("notSet")}</NativeSelectOption>
          {divisions.data?.map((unit) => (
            <NativeSelectOption key={unit.id} value={String(unit.id)}>
              {unitName(unit)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="address-districtId" label={t("districtOptional")}>
          <FormSelect
            id="address-districtId"
            control={control}
            name="districtId"
            disabled={!divisionId}
          >
            <NativeSelectOption value="">{t("notSet")}</NativeSelectOption>
            {districts.data?.map((unit) => (
              <NativeSelectOption key={unit.id} value={String(unit.id)}>
                {unitName(unit)}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
        <FormField id="address-upazilaId" label={t("upazilaOptional")}>
          <FormSelect
            id="address-upazilaId"
            control={control}
            name="upazilaId"
            disabled={!districtId}
          >
            <NativeSelectOption value="">{t("notSet")}</NativeSelectOption>
            {upazilas.data?.map((unit) => (
              <NativeSelectOption key={unit.id} value={String(unit.id)}>
                {unitName(unit)}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        {input("city", t("cityOptional"))}
        {input("postalCode", t("postalCodeOptional"))}
      </div>
    </FormSheet>
  )
}
