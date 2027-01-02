"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import {
  Controller,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form"

import {
  OrganizationStatus,
  type OrganizationOverviewDto,
} from "~/api/generated/model"
import {
  organizationCreate,
  organizationUpdate,
} from "~/api/generated/platform-organizations"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { SlugStatus } from "~/components/slug-status"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelectOption } from "~/components/ui/native-select"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { appConfig } from "~/config/app-config"
import { slugCheckKey } from "~/lib/tenancy/slug-check"
import { slugify, SLUG_MAX_LENGTH } from "~/lib/tenancy/slugs"

import {
  createSchoolSchema,
  parseCount,
  PLAN_CODES,
  SCHOOL_STARTS,
  SCHOOL_TYPES,
  schoolDetailsSchema,
  statusSchema,
  type CreateSchoolForm,
  type SchoolDetailsForm,
  type StatusForm,
} from "../schemas"
import { useSchoolSaved, type SchoolSheetProps } from "./plan-sheets"

const EMPTY: CreateSchoolForm = {
  name: "",
  slug: "",
  type: "school",
  planCode: "free",
  start: "trial",
  days: "30",
  ownerName: "",
  ownerEmail: "",
  ownerPhone: "",
}

/**
 * Makes a school for a customer (PRD 6.1), with its owner's account when
 * they have none yet, then opens its page.
 */
export function CreateSchoolSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("admin.schools.createSheet")
  const tSchools = useTranslations("admin.schools")
  const tNames = useTranslations("admin.plans.names")
  const tv = useTranslations("validation")
  const router = useRouter()
  const queryClient = useQueryClient()
  // The address follows the name until someone types one.
  const [slugEdited, setSlugEdited] = useState(false)
  const changeOpen = (next: boolean) => {
    setSlugEdited(false)
    onOpenChange(next)
  }
  const saved = useSchoolSaved(changeOpen)

  const sheet = useMutationForm({
    schema: createSchoolSchema,
    defaultValues: EMPTY,
    messages: {
      SLUG_TAKEN: tv("slugTaken"),
      SLUG_RESERVED: tv("slugReserved"),
      IDENTIFIER_CONFLICT: t("ownerConflict"),
      OWNER_ACCOUNT_BLOCKED: t("ownerBlocked"),
    },
    submit: async (form) => {
      try {
        return await organizationCreate({
          name: form.name,
          slug: form.slug,
          type: form.type,
          planCode: form.planCode,
          ...(form.start === "trial" && { trialDays: parseCount(form.days)! }),
          owner: {
            name: form.ownerName,
            ...(form.ownerEmail && { email: form.ownerEmail }),
            ...(form.ownerPhone && { phone: form.ownerPhone }),
          },
        })
      } catch (error) {
        // "Is free" under the address may be half a minute old.
        void queryClient.invalidateQueries({ queryKey: slugCheckKey })
        throw error
      }
    },
    onSuccess: async (school, form) => {
      await saved(
        form.ownerEmail
          ? t("savedEmail", { name: school.name, email: form.ownerEmail })
          : t("saved", { name: school.name })
      )
      router.push(`/schools/${school.id}`)
    },
  })
  const { discard, errorOf } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control, setValue } = sheet.form
  const slug = useWatch({ control, name: "slug" })
  const start = useWatch({ control, name: "start" })
  const nameField = register("name")
  const slugField = register("slug")
  const { rootDomain } = appConfig

  const pickSlug = (value: string) => {
    setSlugEdited(true)
    setValue("slug", value, { shouldDirty: true, shouldValidate: true })
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={changeOpen}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <FormField id="new-name" label={t("name")} error={errorOf("name")}>
        <Input
          id="new-name"
          autoComplete="off"
          {...ariaFor("new-name", errorOf("name"))}
          {...nameField}
          onChange={(event) => {
            void nameField.onChange(event)
            if (!slugEdited) {
              setValue("slug", slugify(event.target.value), {
                shouldDirty: true,
              })
            }
          }}
        />
      </FormField>
      <div className="flex flex-col gap-2">
        <FormField
          id="new-slug"
          label={tSchools("address")}
          error={errorOf("slug")}
        >
          <div className="flex items-center gap-2">
            <Input
              id="new-slug"
              maxLength={SLUG_MAX_LENGTH}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              {...ariaFor("new-slug", errorOf("slug"))}
              {...slugField}
              onChange={(event) => {
                setSlugEdited(true)
                void slugField.onChange(event)
              }}
            />
            <span className="shrink-0 text-sm text-muted-foreground">
              .{rootDomain}
            </span>
          </div>
        </FormField>
        {!errorOf("slug") && (
          <SlugStatus
            slug={slug.trim().toLowerCase()}
            rootDomain={rootDomain}
            onPick={pickSlug}
          />
        )}
      </div>
      <TypeField id="new-type" control={control} name="type" />
      <FormField id="new-plan" label={tSchools("plan")}>
        <FormSelect
          id="new-plan"
          className="w-full"
          control={control}
          name="planCode"
        >
          {PLAN_CODES.map((code) => (
            <NativeSelectOption key={code} value={code}>
              {tNames(code)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <FormField id="new-start" label={t("start")}>
        <FormSelect
          id="new-start"
          className="w-full"
          control={control}
          name="start"
        >
          {SCHOOL_STARTS.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`starts.${value}`)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {start === "trial" && (
        <div className="flex flex-col gap-2">
          <FormField id="new-days" label={t("days")} error={errorOf("days")}>
            <Input
              id="new-days"
              inputMode="numeric"
              autoComplete="off"
              {...register("days")}
              {...ariaFor("new-days", errorOf("days"))}
            />
          </FormField>
          <p className="text-sm text-muted-foreground">{t("trialHint")}</p>
        </div>
      )}
      <fieldset className="flex flex-col gap-4 border-t pt-4">
        <legend className="sr-only">{t("owner")}</legend>
        <div aria-hidden className="text-sm font-semibold">
          {t("owner")}
        </div>
        <p className="text-sm text-muted-foreground">{t("ownerHint")}</p>
        {(
          [
            ["ownerName", "text"],
            ["ownerEmail", "email"],
            ["ownerPhone", "tel"],
          ] as const
        ).map(([name, type]) => (
          <FormField
            key={name}
            id={`new-${name}`}
            label={t(name)}
            error={errorOf(name)}
          >
            <Input
              id={`new-${name}`}
              type={type}
              autoComplete="off"
              {...register(name)}
              {...ariaFor(`new-${name}`, errorOf(name))}
            />
          </FormField>
        ))}
      </fieldset>
    </FormSheet>
  )
}

/** The kind of institution, on both sheets. */
function TypeField<F extends FieldValues>({
  id,
  control,
  name,
}: {
  id: string
  control: Control<F>
  name: Path<F>
}) {
  const t = useTranslations("admin.schools")
  return (
    <FormField id={id} label={t("type")}>
      <FormSelect id={id} className="w-full" control={control} name={name}>
        {SCHOOL_TYPES.map((type) => (
          <NativeSelectOption key={type} value={type}>
            {t(`types.${type}`)}
          </NativeSelectOption>
        ))}
      </FormSelect>
    </FormField>
  )
}

/** The school's name and kind. Its address is the school's own to change. */
export function EditSchoolSheet({
  open,
  onOpenChange,
  school,
}: SchoolSheetProps) {
  const t = useTranslations("admin.schools.editSheet")
  const tCreate = useTranslations("admin.schools.createSheet")
  const saved = useSchoolSaved(onOpenChange)
  const current: SchoolDetailsForm = { name: school.name, type: school.type }

  const sheet = useMutationForm({
    schema: schoolDetailsSchema,
    defaultValues: current,
    submit: (form) => organizationUpdate(school.id, form),
    onSuccess: () => saved(t("saved")),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, school])

  const { register, control } = sheet.form
  const error = sheet.errorOf("name")
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <FormField id="edit-name" label={tCreate("name")} error={error}>
        <Input
          id="edit-name"
          autoComplete="off"
          {...register("name")}
          {...ariaFor("edit-name", error)}
        />
      </FormField>
      <TypeField id="edit-type" control={control} name="type" />
    </FormSheet>
  )
}

/** What a school can be moved to; `trial` only if it ever had one. */
function statusChoices(school: OrganizationOverviewDto): OrganizationStatus[] {
  const offered: OrganizationStatus[] = [
    ...(school.trialEndsAt ? [OrganizationStatus.trial] : []),
    OrganizationStatus.active,
    OrganizationStatus.past_due,
    OrganizationStatus.suspended,
    OrganizationStatus.archived,
  ]
  return offered.includes(school.status) ? offered : [school.status, ...offered]
}

/** Suspends, restores or archives a school, each with what it means. */
export function SchoolStatusSheet({
  open,
  onOpenChange,
  school,
}: SchoolSheetProps) {
  const t = useTranslations("admin.schools.statusSheet")
  const tStatus = useTranslations("admin.schools.statuses")
  const saved = useSchoolSaved(onOpenChange)
  const current: StatusForm = { status: school.status }

  const sheet = useMutationForm({
    schema: statusSchema,
    defaultValues: current,
    submit: (form) => organizationUpdate(school.id, form),
    onSuccess: (_, form) => saved(t("saved", { status: tStatus(form.status) })),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, school])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <Controller
        control={sheet.form.control}
        name="status"
        render={({ field }) => (
          <RadioGroup
            aria-label={t("title")}
            value={field.value}
            onValueChange={(status) =>
              field.onChange(status as OrganizationStatus)
            }
          >
            {statusChoices(school).map((status) => (
              <Label
                key={status}
                className="flex items-start gap-3 rounded-lg border p-3 font-normal has-data-checked:border-primary"
              >
                <RadioGroupItem value={status} className="mt-0.5" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{tStatus(status)}</span>
                  <span className="text-muted-foreground">
                    {t(`hints.${status}`)}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        )}
      />
    </FormSheet>
  )
}
