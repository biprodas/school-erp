"use client"

import { useTranslations } from "next-intl"
import { Controller } from "react-hook-form"

import { settingsUpdateNotifications } from "~/api/generated/tenant-settings"
import { Switch } from "~/components/ui/switch"

import type { SchoolSettings } from "../api"
import { useSettingsForm } from "../use-settings-form"
import {
  CHANNELS,
  EVENTS,
  notificationsSchema,
  notificationsValues,
} from "../workflow-forms"
import { SaveBar, SettingsSection } from "./settings-parts"

/** `/app/settings/notifications` (PRD 6.13): what is sent, and how. */
export function NotificationSettings() {
  const t = useTranslations("settings.notifications")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <Events saved={settings.notifications} editable={editable} />
      )}
    </SettingsSection>
  )
}

function Events({
  saved,
  editable,
}: {
  saved: SchoolSettings["notifications"]
  editable: boolean
}) {
  const t = useTranslations("settings.notifications")
  const form = useSettingsForm({
    schema: notificationsSchema,
    saved: notificationsValues(saved),
    submit: (events) => settingsUpdateNotifications({ events }),
  })
  const { control } = form.form

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-4"
    >
      <div className="max-w-3xl overflow-hidden rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="p-4 font-medium">
                {t("event")}
              </th>
              {CHANNELS.map((channel) => (
                <th
                  key={channel}
                  scope="col"
                  className="p-4 text-center font-medium"
                >
                  {t(`channels.${channel}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {EVENTS.map((event) => (
              <tr key={event}>
                <th scope="row" className="p-4 text-left font-normal">
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{t(`events.${event}`)}</span>
                    <span className="text-muted-foreground">
                      {t(`hints.${event}`)}
                    </span>
                  </span>
                </th>
                {CHANNELS.map((channel) => (
                  <td key={channel} className="p-4 text-center">
                    <Controller
                      control={control}
                      name={`${event}.${channel}`}
                      render={({ field }) => (
                        <Switch
                          aria-label={`${t(`events.${event}`)}: ${t(`channels.${channel}`)}`}
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={!editable}
                        />
                      )}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">{t("later")}</p>
      <SaveBar form={form} />
    </form>
  )
}
