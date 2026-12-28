"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"

import type { Guardian, UpdateGuardianDto } from "~/api/generated/model"
import { guardianUpdate } from "~/api/generated/tenant-guardians"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { invalidateApi } from "~/lib/api/invalidate"

import { guardianSchema, type GuardianForm } from "../schemas"

const values = (g: Guardian): GuardianForm => ({
  name: g.name,
  nameBn: g.nameBn ?? "",
  phone: g.phone ?? "",
  email: g.email ?? "",
  occupation: g.occupation ?? "",
  income: g.income === null ? "" : String(g.income / 100),
  address: g.address ?? "",
  nid: g.nid ?? "",
})

/** Empty clears the field (the API takes null though it types strings). */
const orNull = (value: string) => (value || null) as string | undefined

/**
 * Edit a guardian's details. Their portal sign-in stays as it was made;
 * a phone already used by another guardian is refused.
 */
export function GuardianSheet({
  open,
  onOpenChange,
  guardian,
  mayWriteNid,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  guardian: Guardian
  mayWriteNid: boolean
}) {
  const t = useTranslations("guardians.detail")
  const queryClient = useQueryClient()

  const sheet = useMutationForm({
    schema: guardianSchema,
    defaultValues: values(guardian),
    submit: (form) => {
      const body: UpdateGuardianDto = {
        name: form.name,
        nameBn: orNull(form.nameBn),
        // Both always sent: the API needs one of them.
        phone: orNull(form.phone),
        email: orNull(form.email),
        occupation: orNull(form.occupation),
        income: (form.income ? Math.round(Number(form.income) * 100) : null) as
          number | undefined,
        address: orNull(form.address),
        ...(mayWriteNid && { nid: orNull(form.nid) }),
      }
      return guardianUpdate(guardian.id, body)
    },
    messages: {
      GUARDIAN_PHONE_TAKEN: t("phoneTaken"),
      INVALID_PHONE: t("phoneInvalid"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/guardians", "/api/students")
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(values(guardian))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, guardian])

  const { register } = sheet.form
  const input = (
    name: Exclude<keyof GuardianForm, "address">,
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => (
    <FormField
      id={`guardian-${name}`}
      label={label}
      error={sheet.errorOf(name)}
    >
      <Input
        id={`guardian-${name}`}
        autoComplete="off"
        {...props}
        {...register(name)}
        {...ariaFor(`guardian-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editTitle", { name: guardian.name })}
      description={t("editDescription")}
      form={sheet}
      submitLabel={t("save")}
    >
      {input("name", t("name"))}
      {input("nameBn", t("nameBnOptional"), { lang: "bn" })}
      <div className="grid gap-4 sm:grid-cols-2">
        {input("phone", t("phoneOptional"), { type: "tel", inputMode: "tel" })}
        {input("email", t("emailOptional"), { type: "email" })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {input("occupation", t("occupationOptional"))}
        {input("income", t("incomeOptional"), { inputMode: "decimal" })}
      </div>
      <FormField
        id="guardian-address"
        label={t("addressOptional")}
        error={sheet.errorOf("address")}
      >
        <Textarea id="guardian-address" rows={2} {...register("address")} />
      </FormField>
      {mayWriteNid && input("nid", t("nidOptional"), { inputMode: "numeric" })}
    </FormSheet>
  )
}
