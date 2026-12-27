"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller, type Control, type Path } from "react-hook-form"

import type { AttachGuardianDto, StudentGuardian } from "~/api/generated/model"
import {
  guardianFindAll,
  guardianPortalSlip,
  studentGuardianAttach,
  studentGuardianDetach,
  studentGuardianUpdateLink,
} from "~/api/generated/tenant-guardians"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelectOption } from "~/components/ui/native-select"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { GuardianPicker } from "~/features/pickers/pickers"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  guardianLinkEditSchema,
  guardianLinkSchema,
  type GuardianLinkEditForm,
  type GuardianLinkForm,
} from "../../profile-schemas"
import { RELATIONS } from "../../schemas"
import { PortalSlipButton } from "../portal-slip"
import { Panel } from "./profile-bits"

/**
 * The student's guardians, main contact first. Staff link one already on
 * file or a new one, change a link's relation and flags, and unlink.
 */
export function GuardiansTab({
  studentId,
  links,
}: {
  studentId: string
  links: StudentGuardian[]
}) {
  const t = useTranslations("students.profile")
  const tr = useTranslations("students.relations")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const sorted = [...links].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary)
  )

  const [linking, setLinking] = useState(false)
  const [editing, setEditing] = useState<StudentGuardian | null>(null)
  const [unlinking, setUnlinking] = useState<StudentGuardian | null>(null)

  const detach = useMutation({
    mutationFn: (linkId: string) => studentGuardianDetach(studentId, linkId),
    onSuccess: async () => {
      await invalidateApi(
        queryClient,
        `/api/students/${studentId}`,
        "/api/guardians"
      )
      setUnlinking(null)
      toast.add({
        title: t("guardianUnlinked"),
        type: "success",
        timeout: 4000,
      })
    },
  })

  const mayEdit = can(permissions, "guardians:update")
  const mayUnlink = can(permissions, "guardians:delete")

  return (
    <Panel
      id="guardians-heading"
      title={t("tabs.guardians")}
      actions={
        can(permissions, "guardians:create") && (
          <Button size="sm" onClick={() => setLinking(true)}>
            <PlusIcon aria-hidden />
            {t("linkGuardian")}
          </Button>
        )
      }
    >
      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noGuardians")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sorted.map((link) => (
            <li
              key={link.id}
              className="flex flex-col gap-1 rounded-lg border p-3"
            >
              <p className="font-medium">{link.guardian.name}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{tr(link.relation)}</span>
                {link.isPrimary && <Badge>{t("primaryGuardian")}</Badge>}
                {link.isEmergency && (
                  <Badge variant="secondary">{t("emergencyGuardian")}</Badge>
                )}
              </p>
              {link.guardian.phone && (
                <a
                  href={`tel:${link.guardian.phone}`}
                  className="text-sm underline-offset-4 hover:underline"
                >
                  {link.guardian.phone}
                </a>
              )}
              {link.guardian.email && (
                <p className="text-sm break-all">{link.guardian.email}</p>
              )}
              <p className="text-sm text-muted-foreground">
                {link.guardian.userId ? t("portalYes") : t("portalNo")}
              </p>
              {(mayEdit || mayUnlink) && (
                <div className="mt-1 flex flex-wrap gap-2">
                  {mayEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t("editLinkOf", { name: link.guardian.name })}
                      onClick={() => setEditing(link)}
                    >
                      {t("edit")}
                    </Button>
                  )}
                  {mayEdit && link.guardian.userId && (
                    <PortalSlipButton
                      name={link.guardian.name}
                      issue={() => guardianPortalSlip(link.guardian.id)}
                      variant="ghost"
                      size="sm"
                    />
                  )}
                  {mayUnlink && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      aria-label={t("unlinkOf", { name: link.guardian.name })}
                      onClick={() => {
                        detach.reset()
                        setUnlinking(link)
                      }}
                    >
                      {t("unlink")}
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <LinkSheet
        open={linking}
        onOpenChange={setLinking}
        studentId={studentId}
        firstGuardian={links.length === 0}
      />
      <EditLinkSheet
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        studentId={studentId}
        link={editing}
      />
      <ConfirmDialog
        open={unlinking !== null}
        onOpenChange={(open) => !open && setUnlinking(null)}
        title={t("unlinkTitle", { name: unlinking?.guardian.name ?? "" })}
        description={
          unlinking?.isPrimary
            ? t("unlinkPrimaryDescription")
            : t("unlinkDescription")
        }
        confirmLabel={t("unlink")}
        pending={detach.isPending}
        error={detach.error ? ta(apiErrorMessage(detach.error)) : null}
        onConfirm={() => {
          if (unlinking) detach.mutate(unlinking.id)
        }}
      />
    </Panel>
  )
}

const emptyLink = (firstGuardian: boolean): GuardianLinkForm => ({
  mode: "existing",
  guardianId: "",
  name: "",
  phone: "",
  email: "",
  relation: firstGuardian ? "father" : "mother",
  isPrimary: firstGuardian,
  isEmergency: false,
})

/** The request: the guardian found or picked, else a new one. */
function toAttach(form: GuardianLinkForm): AttachGuardianDto {
  const flags = {
    relation: form.relation,
    isPrimary: form.isPrimary,
    isEmergency: form.isEmergency,
  }
  if (form.guardianId) return { ...flags, guardianId: form.guardianId }
  return {
    ...flags,
    createGuardian: {
      name: form.name,
      phone: form.phone || undefined,
      email: form.email || undefined,
    },
  }
}

function LinkSheet({
  open,
  onOpenChange,
  studentId,
  firstGuardian,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  firstGuardian: boolean
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()

  const sheet = useMutationForm({
    schema: guardianLinkSchema,
    defaultValues: emptyLink(firstGuardian),
    submit: (form) => studentGuardianAttach(studentId, toAttach(form)),
    messages: {
      GUARDIAN_ALREADY_LINKED: t("alreadyLinked"),
      INVALID_PHONE: t("guardianPhoneInvalid"),
    },
    onSuccess: async (link) => {
      await invalidateApi(
        queryClient,
        `/api/students/${studentId}`,
        "/api/guardians"
      )
      toast.add({
        title: t("guardianLinked", { name: link.guardian.name }),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(emptyLink(firstGuardian))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control, watch, setValue, getValues } = sheet.form
  const mode = watch("mode")
  const found = mode === "new" && watch("guardianId") !== ""

  /** A phone already on file links that guardian instead of a new one. */
  async function lookUp() {
    const phone = getValues("phone").trim()
    if (phone.replace(/\D/g, "").length < 10) return
    try {
      const match = (await guardianFindAll({ phone, limit: 1 })).items[0]
      if (match && getValues("phone").trim() === phone) {
        setValue("guardianId", match.id, { shouldDirty: true })
        setValue("name", match.name, { shouldDirty: true })
      }
    } catch {
      // Nothing shown; the server links by phone anyway.
    }
  }

  const input = (
    name: "name" | "phone" | "email",
    label: string,
    props: React.ComponentProps<typeof Input> = {},
    events: { onChange?: () => void; onBlur?: () => void } = {}
  ) => (
    <FormField id={`link-${name}`} label={label} error={sheet.errorOf(name)}>
      <Input
        id={`link-${name}`}
        autoComplete="off"
        {...props}
        {...register(name, events)}
        {...ariaFor(`link-${name}`, sheet.errorOf(name))}
      />
    </FormField>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("linkGuardian")}
      description={t("linkDescription")}
      form={sheet}
      submitLabel={t("link")}
    >
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <RadioGroup
            aria-label={t("linkWho")}
            value={field.value}
            onValueChange={(value) => {
              field.onChange(value)
              setValue("guardianId", "")
              setValue("name", "")
              sheet.form.clearErrors()
            }}
            className="flex flex-wrap gap-4"
          >
            {(["existing", "new"] as const).map((value) => (
              <Label
                key={value}
                className="flex items-center gap-2 text-sm font-normal"
              >
                <RadioGroupItem value={value} />
                {value === "existing"
                  ? t("existingGuardian")
                  : t("newGuardian")}
              </Label>
            ))}
          </RadioGroup>
        )}
      />

      {mode === "existing" ? (
        <Controller
          control={control}
          name="guardianId"
          render={({ field }) => (
            <GuardianPicker
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? "")}
              error={sheet.errorOf("guardianId")}
              required
            />
          )}
        />
      ) : (
        <>
          {input(
            "phone",
            t("phoneOptional"),
            { type: "tel", inputMode: "tel" },
            {
              onChange: () => {
                // A new number: no longer the guardian found.
                if (getValues("guardianId")) {
                  setValue("guardianId", "")
                  setValue("name", "")
                }
              },
              onBlur: () => void lookUp(),
            }
          )}
          {found ? (
            <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm">
              {t("guardianOnFile", { name: watch("name") })}
            </p>
          ) : (
            <>
              {input("name", t("guardianName"))}
              {input("email", t("emailOptional"), { type: "email" })}
              <p className="-mt-2 text-sm text-muted-foreground">
                {t("newGuardianHint")}
              </p>
            </>
          )}
        </>
      )}

      <LinkFields control={control} errorOf={sheet.errorOf} prefix="link" />
    </FormSheet>
  )
}

function EditLinkSheet({
  open,
  onOpenChange,
  studentId,
  link,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  studentId: string
  link: StudentGuardian | null
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const values = (): GuardianLinkEditForm => ({
    relation: link?.relation ?? "father",
    isPrimary: link?.isPrimary ?? false,
    isEmergency: link?.isEmergency ?? false,
  })

  const sheet = useMutationForm({
    schema: guardianLinkEditSchema,
    defaultValues: values(),
    submit: (form) => studentGuardianUpdateLink(studentId, link!.id, form),
    onSuccess: async () => {
      await invalidateApi(queryClient, `/api/students/${studentId}`)
      toast.add({ title: t("linkSaved"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(values())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, link])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editLinkOf", { name: link?.guardian.name ?? "" })}
      form={sheet}
      submitLabel={t("save")}
    >
      <LinkFields
        control={sheet.form.control}
        errorOf={sheet.errorOf}
        prefix="edit-link"
      />
    </FormSheet>
  )
}

type LinkFlags = Pick<
  GuardianLinkForm,
  "relation" | "isPrimary" | "isEmergency"
>

/** Relation, main contact and emergency contact: shared by both sheets. */
function LinkFields<F extends LinkFlags>({
  control,
  errorOf,
  prefix,
}: {
  control: Control<F>
  errorOf: (name: Path<F>) => string | undefined
  prefix: string
}) {
  const t = useTranslations("students.profile")
  const tr = useTranslations("students.relations")
  const name = (key: keyof LinkFlags) => key as Path<F>
  const flag = (key: "isPrimary" | "isEmergency", label: string) => (
    <Controller
      control={control}
      name={name(key)}
      render={({ field }) => (
        <Label className="flex items-start gap-2 text-sm font-normal">
          <Checkbox
            checked={field.value === true}
            onCheckedChange={(checked) => field.onChange(checked === true)}
            className="mt-0.5"
          />
          <span>{label}</span>
        </Label>
      )}
    />
  )

  return (
    <>
      <FormField
        id={`${prefix}-relation`}
        label={t("relation")}
        error={errorOf(name("relation"))}
      >
        <FormSelect
          id={`${prefix}-relation`}
          control={control}
          name={name("relation")}
        >
          {RELATIONS.map((r) => (
            <NativeSelectOption key={r} value={r}>
              {tr(r)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {flag("isPrimary", t("makePrimary"))}
      {flag("isEmergency", t("makeEmergency"))}
    </>
  )
}
