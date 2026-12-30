"use client"

import { useTranslations } from "next-intl"

import { settingsUpdateSecurity } from "~/api/generated/tenant-settings"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { NativeSelectOption } from "~/components/ui/native-select"

import type { SchoolSettings } from "../api"
import { useIdleText } from "../use-idle-text"
import { useSettingsForm } from "../use-settings-form"
import { idleChoices, securitySchema } from "../workflow-forms"
import { SaveBar, SettingsGroup, SettingsSection } from "./settings-parts"

/** `/app/settings/security` (PRD 6.24): when an unused sign-in ends. */
export function SecuritySettings() {
  const t = useTranslations("settings.security")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <SecurityFields saved={settings.security} editable={editable} />
      )}
    </SettingsSection>
  )
}

function SecurityFields({
  saved,
  editable,
}: {
  saved: SchoolSettings["security"]
  editable: boolean
}) {
  const t = useTranslations("settings.security")
  const idleText = useIdleText()
  const form = useSettingsForm({
    schema: securitySchema,
    saved: { idle: String(saved.sessionIdleMinutes ?? "") },
    submit: ({ idle }) =>
      settingsUpdateSecurity({ sessionIdleMinutes: Number(idle) || null }),
  })

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={!editable}>
        <SettingsGroup title={t("idleTitle")} hint={t("idleHint")}>
          <FormField id="security-idle" label={t("idle")}>
            <FormSelect
              id="security-idle"
              control={form.form.control}
              name="idle"
            >
              <NativeSelectOption value="">{idleText(null)}</NativeSelectOption>
              {idleChoices(saved.sessionIdleMinutes).map((minutes) => (
                <NativeSelectOption key={minutes} value={minutes}>
                  {idleText(minutes)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}
