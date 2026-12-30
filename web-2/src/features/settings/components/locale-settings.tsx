"use client"

import { useTranslations } from "next-intl"
import { Controller } from "react-hook-form"

import {
  LocaleSettingsDtoDateFormat,
  LocaleSettingsDtoLanguage,
} from "~/api/generated/model"
import { settingsUpdateLocale } from "~/api/generated/tenant-settings"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { Checkbox } from "~/components/ui/checkbox"
import { FieldDescription } from "~/components/ui/field"
import { NativeSelectOption } from "~/components/ui/native-select"
import { formatDate, toBanglaDigits } from "~/lib/format"

import type { SchoolSettings } from "../api"
import {
  localeSchema,
  timeZones,
  WEEKDAYS,
  type LocaleForm,
} from "../locale-form"
import { useSchoolToday } from "../use-school-today"
import { useSettingsForm } from "../use-settings-form"
import { SaveBar, SettingsGroup, SettingsSection } from "./settings-parts"

/** `/app/settings/locale` (PRD 6.24): language, dates, digits and the week. */
export function LocaleSettings() {
  const t = useTranslations("settings.locale")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <LocaleFields saved={settings.locale} editable={editable} />
      )}
    </SettingsSection>
  )
}

function values(saved: SchoolSettings["locale"]): LocaleForm {
  const { language, dateFormat, numerals, timeZone, weekStart } = saved
  return {
    language,
    dateFormat,
    numerals,
    timeZone,
    weekStart,
    weekendDays: saved.weekendDays,
  }
}

function LocaleFields({
  saved,
  editable,
}: {
  saved: SchoolSettings["locale"]
  editable: boolean
}) {
  const t = useTranslations("settings.locale")
  const tl = useTranslations("common.languages")
  const td = useTranslations("portal.attendance.weekdays")
  const today = useSchoolToday()
  const form = useSettingsForm({
    schema: localeSchema,
    saved: values(saved),
    submit: settingsUpdateLocale,
  })
  const { control } = form.form

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      className="flex flex-col gap-6"
      aria-label={t("title")}
    >
      <fieldset disabled={!editable} className="flex flex-col gap-6">
        <SettingsGroup title={t("languageTitle")} hint={t("languageHint")}>
          <FormField id="locale-language" label={t("language")}>
            <FormSelect id="locale-language" control={control} name="language">
              {Object.values(LocaleSettingsDtoLanguage).map((language) => (
                <NativeSelectOption key={language} value={language}>
                  {tl(language)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
        </SettingsGroup>

        <SettingsGroup title={t("writingTitle")} hint={t("writingHint")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="locale-dateFormat" label={t("dateFormat")}>
              <FormSelect
                id="locale-dateFormat"
                control={control}
                name="dateFormat"
              >
                {Object.values(LocaleSettingsDtoDateFormat).map((format) => (
                  <NativeSelectOption key={format} value={format}>
                    {formatDate(today, { format })}
                  </NativeSelectOption>
                ))}
              </FormSelect>
            </FormField>
            <FormField id="locale-numerals" label={t("numerals")}>
              <FormSelect
                id="locale-numerals"
                control={control}
                name="numerals"
              >
                {(["en", "bn"] as const).map((numerals) => (
                  <NativeSelectOption key={numerals} value={numerals}>
                    {t(`digits.${numerals}`, {
                      example:
                        numerals === "bn" ? toBanglaDigits("12,345") : "12,345",
                    })}
                  </NativeSelectOption>
                ))}
              </FormSelect>
            </FormField>
          </div>
        </SettingsGroup>

        <SettingsGroup title={t("weekTitle")} hint={t("weekHint")}>
          <FormField id="locale-weekStart" label={t("weekStart")}>
            <FormSelect
              id="locale-weekStart"
              control={control}
              name="weekStart"
            >
              {WEEKDAYS.map((day) => (
                <NativeSelectOption key={day} value={day}>
                  {td(day)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
          <Controller
            control={control}
            name="weekendDays"
            render={({ field }) => (
              <div
                role="group"
                aria-labelledby="locale-weekend"
                className="flex flex-col gap-2"
              >
                <span id="locale-weekend" className="text-sm font-medium">
                  {t("weekend")}
                </span>
                <div className="flex flex-wrap gap-x-5 gap-y-3">
                  {WEEKDAYS.map((day) => (
                    <label
                      key={day}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={field.value.includes(day)}
                        disabled={!editable}
                        onCheckedChange={(checked) =>
                          field.onChange(
                            WEEKDAYS.filter((d) =>
                              d === day ? checked : field.value.includes(d)
                            )
                          )
                        }
                      />
                      {td(day)}
                    </label>
                  ))}
                </div>
                {form.errorOf("weekendDays") && (
                  <p role="alert" className="text-sm text-destructive">
                    {form.errorOf("weekendDays")}
                  </p>
                )}
              </div>
            )}
          />
        </SettingsGroup>

        <SettingsGroup title={t("timeZone")} hint={t("timeZoneHint")}>
          <FormField id="locale-timeZone" label={t("timeZone")}>
            <FormSelect id="locale-timeZone" control={control} name="timeZone">
              {timeZones(saved.timeZone).map((zone) => (
                <NativeSelectOption key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
          <FieldDescription>{t("currencyNote")}</FieldDescription>
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}
