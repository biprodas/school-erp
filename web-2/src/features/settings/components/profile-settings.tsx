"use client"

import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { Controller, useWatch } from "react-hook-form"

import {
  settingsUploadLogo,
  settingsUploadSignerSignature,
} from "~/api/generated/tenant-settings"
import { SchoolLogo } from "~/components/common/school-logo"
import { FileDrop } from "~/components/file-drop"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { Button } from "~/components/ui/button"
import { FieldDescription } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { SCHOOL_TYPES } from "~/features/onboarding/api"
import { foregroundOn } from "~/lib/brand-colors"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  updateOrganizationSettings,
  updateProfileSettings,
  type SchoolSettings,
} from "../api"
import {
  profileChanges,
  profileSchema,
  profileValues,
  type ProfileForm,
} from "../profile-form"
import { useRefreshSettings, useSettingsForm } from "../use-settings-form"
import { LetterheadPreview } from "./letterhead-preview"
import {
  SaveBar,
  SettingsGroup,
  SettingsSection,
  SwitchRow,
} from "./settings-parts"

type TextName = {
  [K in keyof ProfileForm]: ProfileForm[K] extends string ? K : never
}[keyof ProfileForm]
type FlagName = Exclude<keyof ProfileForm, TextName>

const HEX = /^#[0-9a-f]{6}$/i
/** The design system's own green, where the colour picker starts. */
const STANDARD_COLOR = "#166534"

/**
 * `/app/settings/profile` (PRD 6.24): who the school is, how to reach it,
 * and how it looks on screen and on paper. The text saves together; the
 * logo and signatures save as soon as they are chosen.
 */
export function ProfileSettings() {
  const t = useTranslations("settings.profile")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <ProfileFields settings={settings} editable={editable} />
      )}
    </SettingsSection>
  )
}

function ProfileFields({
  settings,
  editable,
}: {
  settings: SchoolSettings
  editable: boolean
}) {
  const t = useTranslations("settings.profile")
  // The setup wizard asks for the same details.
  const tp = useTranslations("onboarding.profile")
  const refresh = useRefreshSettings()
  const saved = profileValues(settings)
  const form = useSettingsForm({
    schema: profileSchema,
    saved,
    submit: async (values) => {
      const changes = profileChanges(saved, values)
      if (changes.organization) {
        await updateOrganizationSettings(changes.organization)
      }
      if (changes.profile) await updateProfileSettings(changes.profile)
    },
  })

  const { control, register, setValue } = form.form
  const values = useWatch({ control }) as ProfileForm
  const logo = useMutation({
    mutationFn: (file: File) => settingsUploadLogo({ file }),
    onSuccess: async () => {
      await refresh()
      toast.add({ title: tp("logoSaved"), type: "success", timeout: 4000 })
    },
  })
  const ta = useTranslations("apiErrors")
  const color = HEX.test(values.color) ? values.color : null

  const input = (name: TextName) => ({
    id: `profile-${name}`,
    ...register(name),
    ...ariaFor(`profile-${name}`, form.errorOf(name)),
  })
  const field = (name: TextName, label: string) => ({
    id: `profile-${name}`,
    label,
    error: form.errorOf(name),
  })
  const flag = (name: FlagName, label: string, hint?: string) => (
    <Controller
      control={control}
      name={name}
      render={({ field: f }) => (
        <SwitchRow
          label={label}
          hint={hint}
          checked={f.value}
          onChange={f.onChange}
          disabled={!editable}
        />
      )}
    />
  )

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={!editable} className="flex flex-col gap-6">
        <SettingsGroup title={tp("aboutTitle")}>
          <FormField {...field("name", tp("name"))}>
            <Input {...input("name")} autoComplete="organization" />
          </FormField>
          <FormField {...field("nameBn", tp("nameBn"))}>
            <Input {...input("nameBn")} lang="bn" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="profile-type" label={tp("type")}>
              <FormSelect id="profile-type" control={control} name="type">
                {SCHOOL_TYPES.map((type) => (
                  <NativeSelectOption key={type} value={type}>
                    {tp(`types.${type}`)}
                  </NativeSelectOption>
                ))}
              </FormSelect>
            </FormField>
            <FormField {...field("eiin", tp("eiin"))}>
              <Input {...input("eiin")} inputMode="numeric" />
            </FormField>
            <FormField {...field("establishedYear", t("establishedYear"))}>
              <Input {...input("establishedYear")} inputMode="numeric" />
            </FormField>
          </div>
        </SettingsGroup>

        <SettingsGroup title={tp("addressTitle")}>
          <FormField {...field("line1", tp("line1"))}>
            <Input {...input("line1")} autoComplete="address-line1" />
          </FormField>
          <FormField {...field("line2", t("line2"))}>
            <Input {...input("line2")} autoComplete="address-line2" />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField {...field("area", tp("area"))}>
              <Input {...input("area")} autoComplete="address-level3" />
            </FormField>
            <FormField {...field("district", tp("district"))}>
              <Input {...input("district")} autoComplete="address-level2" />
            </FormField>
            <FormField {...field("postCode", tp("postCode"))}>
              <Input
                {...input("postCode")}
                inputMode="numeric"
                autoComplete="postal-code"
              />
            </FormField>
          </div>
        </SettingsGroup>

        <SettingsGroup title={tp("contactTitle")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField {...field("phone", tp("phone"))}>
              <Input {...input("phone")} type="tel" autoComplete="tel" />
            </FormField>
            <FormField {...field("email", tp("email"))}>
              <Input {...input("email")} type="email" autoComplete="email" />
            </FormField>
          </div>
          <FormField {...field("website", t("website"))}>
            <Input {...input("website")} type="url" autoComplete="url" />
          </FormField>
        </SettingsGroup>

        <SettingsGroup title={t("looksTitle")} hint={t("looksHint")}>
          <div className="flex flex-wrap items-center gap-4">
            <SchoolLogo
              name={settings.organization.name}
              logoUrl={settings.files.logoUrl}
              alt={tp("logoAlt", { name: settings.organization.name })}
              className="size-20"
            />
            {editable && (
              <FileDrop
                className="min-w-56 flex-1"
                purpose="org_logo"
                label={
                  settings.files.logoUrl ? tp("logoChange") : tp("logoUpload")
                }
                onFile={(file) => logo.mutate(file)}
                uploading={logo.isPending}
                error={logo.error ? ta(apiErrorMessage(logo.error)) : null}
              />
            )}
          </div>
          <FormField {...field("color", t("color"))}>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                aria-label={t("pickColor")}
                value={color ?? STANDARD_COLOR}
                onChange={(event) =>
                  setValue("color", event.target.value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                className="h-10 w-14 cursor-pointer rounded-lg border bg-transparent p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50"
              />
              <Input
                {...input("color")}
                placeholder={STANDARD_COLOR}
                spellCheck={false}
                className="w-32"
              />
              {editable && values.color && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setValue("color", "", {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                >
                  {t("standardColor")}
                </Button>
              )}
            </div>
          </FormField>
          {color && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span
                className="rounded-lg px-3 py-2 font-medium"
                style={{ background: color, color: foregroundOn(color) }}
              >
                {t("colorSample")}
              </span>
              {foregroundOn(color) !== "#ffffff" && (
                <span className="text-muted-foreground">{t("lightColor")}</span>
              )}
            </div>
          )}
        </SettingsGroup>

        <SettingsGroup title={t("peopleTitle")} hint={t("peopleHint")}>
          <FormField {...field("principalName", t("principalName"))}>
            <Input {...input("principalName")} autoComplete="off" />
          </FormField>
          <Signature
            signer="principal"
            url={settings.files.principalSignatureUrl}
            editable={editable}
          />
          <FormField {...field("examControllerName", t("examControllerName"))}>
            <Input {...input("examControllerName")} autoComplete="off" />
          </FormField>
          <Signature
            signer="exam_controller"
            url={settings.files.examControllerSignatureUrl}
            editable={editable}
          />
        </SettingsGroup>

        <SettingsGroup title={t("letterheadTitle")} hint={t("letterheadHint")}>
          <LetterheadPreview values={values} logoUrl={settings.files.logoUrl} />
          <FormField {...field("tagline", t("tagline"))}>
            <Input {...input("tagline")} />
          </FormField>
          {flag("showLogo", t("showLogo"))}
          {flag("showAddress", t("showAddress"))}
          {flag("showContact", t("showContact"))}
          {flag("showEiin", t("showEiin"))}
          <FormField {...field("footerText", t("footerText"))}>
            <Textarea {...input("footerText")} rows={2} />
          </FormField>
          <FieldDescription>{t("printedStay")}</FieldDescription>
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}

const SIGNATURE_FIELDS = {
  principal: "principalSignatureFileId",
  exam_controller: "examControllerSignatureFileId",
} as const

/** A signature printed on report cards and certificates: see, replace, remove. */
function Signature({
  signer,
  url,
  editable,
}: {
  signer: keyof typeof SIGNATURE_FIELDS
  url: string | null
  editable: boolean
}) {
  const t = useTranslations("settings.profile")
  const ta = useTranslations("apiErrors")
  const refresh = useRefreshSettings()
  const change = useMutation({
    mutationFn: (file: File | null): Promise<unknown> =>
      file
        ? settingsUploadSignerSignature(signer, { file })
        : updateProfileSettings({ [SIGNATURE_FIELDS[signer]]: null }),
    onSuccess: async (_, file) => {
      await refresh()
      toast.add({
        title: t(file ? "signatureSaved" : "signatureRemoved"),
        type: "success",
        timeout: 4000,
      })
    },
  })
  const name = t(`signatures.${signer}`)

  return (
    <div className="flex flex-col gap-2">
      {url && (
        <div className="flex flex-wrap items-center gap-3">
          {/* White, as on paper: signatures are often scanned on white. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived URL */}
          <img
            src={url}
            alt={name}
            className="h-16 max-w-48 rounded-lg border bg-white object-contain p-1"
          />
          {editable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={change.isPending}
              aria-label={t("removeSignature", { name })}
              onClick={() => change.mutate(null)}
            >
              {t("remove")}
            </Button>
          )}
        </div>
      )}
      {editable && (
        <FileDrop
          purpose="signature"
          label={t(url ? "replaceSignature" : "addSignature", { name })}
          onFile={(file) => change.mutate(file)}
          uploading={change.isPending}
          error={change.error ? ta(apiErrorMessage(change.error)) : null}
        />
      )}
    </div>
  )
}
