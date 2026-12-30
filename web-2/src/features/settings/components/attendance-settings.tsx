"use client"

import { useTranslations } from "next-intl"
import Link from "next/link"
import { useWatch } from "react-hook-form"

import { usePeriodFindAll } from "~/api/generated/tenant-periods"
import { settingsUpdateAttendance } from "~/api/generated/tenant-settings"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { Input } from "~/components/ui/input"
import { NativeSelectOption } from "~/components/ui/native-select"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"

import type { SchoolSettings } from "../api"
import { useSettingsForm } from "../use-settings-form"
import { attendanceSchema } from "../workflow-forms"
import { SaveBar, SettingsGroup, SettingsSection } from "./settings-parts"

/** `/app/settings/attendance` (PRD 6.7): how often, and when it locks. */
export function AttendanceSettings() {
  const t = useTranslations("settings.attendance")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <AttendanceFields saved={settings.attendance} editable={editable} />
      )}
    </SettingsSection>
  )
}

function AttendanceFields({
  saved,
  editable,
}: {
  saved: SchoolSettings["attendance"]
  editable: boolean
}) {
  const t = useTranslations("settings.attendance")
  const form = useSettingsForm({
    schema: attendanceSchema,
    saved: { mode: saved.mode, lockAfterDays: String(saved.lockAfterDays) },
    submit: ({ mode, lockAfterDays }) =>
      settingsUpdateAttendance({ mode, lockAfterDays: Number(lockAfterDays) }),
  })
  const { control, register } = form.form
  const mode = useWatch({ control, name: "mode" })
  const mayRead = can(usePermissions(), "periods:read")
  const periods = usePeriodFindAll({
    query: { enabled: mode === "period" && mayRead },
  })
  const noPeriods =
    mode === "period" && periods.data && !periods.data.some((p) => p.isActive)
  const lockError = form.errorOf("lockAfterDays")

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={!editable} className="flex flex-col gap-6">
        <SettingsGroup title={t("modeTitle")} hint={t("modeHint")}>
          <FormField id="attendance-mode" label={t("mode")}>
            <FormSelect id="attendance-mode" control={control} name="mode">
              {(["day", "period"] as const).map((mode) => (
                <NativeSelectOption key={mode} value={mode}>
                  {t(`modes.${mode}`)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
          {noPeriods && (
            <p role="status" className="text-sm">
              {t.rich("noPeriods", {
                link: (text) => (
                  <Link
                    href="/app/academics/shifts-rooms"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    {text}
                  </Link>
                ),
              })}
            </p>
          )}
        </SettingsGroup>
        <SettingsGroup title={t("lockTitle")} hint={t("lockHint")}>
          <FormField
            id="attendance-lock"
            label={t("lockAfterDays")}
            error={lockError}
          >
            <Input
              id="attendance-lock"
              inputMode="numeric"
              className="w-24"
              {...register("lockAfterDays")}
              {...ariaFor("attendance-lock", lockError)}
            />
          </FormField>
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}
