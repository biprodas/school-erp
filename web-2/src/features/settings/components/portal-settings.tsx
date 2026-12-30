"use client"

import { useTranslations } from "next-intl"
import { Controller, useWatch } from "react-hook-form"

import { useClassFindAll } from "~/api/generated/tenant-classes"
import { settingsUpdatePortal } from "~/api/generated/tenant-settings"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { Checkbox } from "~/components/ui/checkbox"
import { FieldDescription } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"

import type { SchoolSettings } from "../api"
import { useSettingsForm } from "../use-settings-form"
import {
  portalPatch,
  portalSchema,
  portalValues,
  STUDENT_ACCESS,
} from "../workflow-forms"
import { SaveBar, SettingsGroup, SettingsSection } from "./settings-parts"

/** `/app/settings/portal` (PRD 6.3): which students sign in themselves. */
export function PortalSettings() {
  const t = useTranslations("settings.portal")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <PortalFields saved={settings.portal} editable={editable} />
      )}
    </SettingsSection>
  )
}

function PortalFields({
  saved,
  editable,
}: {
  saved: SchoolSettings["portal"]
  editable: boolean
}) {
  const t = useTranslations("settings.portal")
  const maySeeClasses = can(usePermissions(), "classes:read")
  const classes = useClassFindAll(
    { limit: 100 },
    { query: { enabled: maySeeClasses } }
  )
  const list = classes.data?.items ?? []
  const form = useSettingsForm({
    schema: portalSchema,
    saved: portalValues(saved),
    submit: (values) => settingsUpdatePortal(portalPatch(values)),
  })
  const { control, register } = form.form
  const access = useWatch({ control, name: "access" })
  const minLevel = useWatch({ control, name: "minLevel" })
  const included = list.filter(
    (c) =>
      c.level !== null && /^\d+$/.test(minLevel) && c.level >= Number(minLevel)
  )
  const classError = form.errorOf("classIds")

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={!editable} className="flex flex-col gap-6">
        <SettingsGroup title={t("studentsTitle")} hint={t("studentsHint")}>
          <FormField id="portal-access" label={t("who")}>
            <FormSelect id="portal-access" control={control} name="access">
              {STUDENT_ACCESS.map((option) => (
                <NativeSelectOption
                  key={option}
                  value={option}
                  disabled={option === "classes" && !maySeeClasses}
                >
                  {t(`access.${option}`)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
          {access === "level" && (
            <>
              <FormField
                id="portal-minLevel"
                label={t("minLevel")}
                error={form.errorOf("minLevel")}
              >
                <Input
                  id="portal-minLevel"
                  inputMode="numeric"
                  className="w-24"
                  {...register("minLevel")}
                  {...ariaFor("portal-minLevel", form.errorOf("minLevel"))}
                />
              </FormField>
              {classes.isSuccess && (
                <FieldDescription aria-live="polite">
                  {included.length
                    ? t("included", {
                        classes: included.map((c) => c.name).join(", "),
                      })
                    : t("noneIncluded")}
                </FieldDescription>
              )}
            </>
          )}
          {access === "classes" && (
            <Controller
              control={control}
              name="classIds"
              render={({ field }) => (
                <div
                  role="group"
                  aria-labelledby="portal-classes"
                  className="flex flex-col gap-2"
                >
                  <span id="portal-classes" className="text-sm font-medium">
                    {t("classes")}
                  </span>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {list.map((c) => (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={field.value.includes(c.id)}
                          disabled={!editable}
                          onCheckedChange={(checked) =>
                            field.onChange(
                              checked
                                ? [...field.value, c.id]
                                : field.value.filter((id) => id !== c.id)
                            )
                          }
                        />
                        {c.name}
                      </label>
                    ))}
                  </div>
                  {classError && (
                    <p role="alert" className="text-sm text-destructive">
                      {classError}
                    </p>
                  )}
                </div>
              )}
            />
          )}
          <FieldDescription>{t("existingStay")}</FieldDescription>
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}
