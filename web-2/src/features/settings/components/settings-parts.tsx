"use client"

import { useQuery } from "@tanstack/react-query"
import { CircleAlertIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { Switch } from "~/components/ui/switch"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import {
  schoolSettingsQuery,
  type SchoolSettings,
} from "~/features/settings/api"
import { useRecordCrumb } from "~/features/shell/record-crumb"

/**
 * One page of the school settings: loads them, says so when they can only
 * be read, and hands them to the page's form. `crumb` ends the breadcrumb.
 */
export function SettingsSection({
  crumb,
  children,
}: {
  crumb?: string
  children: (settings: SchoolSettings, editable: boolean) => ReactNode
}) {
  const t = useTranslations("settings")
  const editable = can(usePermissions(), "settings:update")
  const settings = useQuery(schoolSettingsQuery())
  useRecordCrumb(crumb)

  if (settings.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }
  if (settings.isError) {
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlertIcon />
        <AlertDescription className="flex flex-col items-start gap-2">
          {t("loadFailed")}
          <Button
            variant="outline"
            size="sm"
            onClick={() => settings.refetch()}
          >
            {t("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <>
      {!editable && (
        <Alert>
          <CircleAlertIcon />
          <AlertDescription>{t("readOnly")}</AlertDescription>
        </Alert>
      )}
      {children(settings.data, editable)}
    </>
  )
}

/** A titled part of a settings form; on wide screens the title is beside it. */
export function SettingsGroup({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    // The rule is on a wrapper: on the fieldset the legend would break it.
    <div className="border-t pt-6 first:border-t-0 first:pt-0">
      <fieldset className="lg:flow-root">
        <legend className="mb-3 flex flex-col gap-0.5 lg:float-left lg:mb-0 lg:w-60 lg:pr-8">
          <span className="font-medium">{title}</span>
          {hint && (
            <span className="text-sm text-muted-foreground">{hint}</span>
          )}
        </legend>
        <div className="flex max-w-2xl flex-col gap-4 lg:ml-60">{children}</div>
      </fieldset>
    </div>
  )
}

/** A switch with its name and what it does. */
export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex items-start justify-between gap-4 text-sm">
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      />
    </label>
  )
}

/** Save and Discard, floating over a long form while it has changes. */
export function SaveBar({
  form,
}: {
  form: {
    isDirty: boolean
    pending: boolean
    rootError: string | null
    discard: () => void
  }
}) {
  const t = useTranslations("settings")
  const tf = useTranslations("forms")
  useUnsavedChanges(form.isDirty)
  if (!form.isDirty) return null
  return (
    <div
      role="region"
      aria-label={t("unsaved")}
      className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-popover p-3 shadow-lg"
    >
      <p
        role={form.rootError ? "alert" : "status"}
        className={form.rootError ? "text-sm text-destructive" : "text-sm"}
      >
        {form.rootError ?? t("notSaved")}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={form.pending}
          onClick={() => form.discard()}
        >
          {tf("unsaved.discard")}
        </Button>
        <Button type="submit" focusableWhenDisabled disabled={form.pending}>
          {form.pending ? tf("saving") : t("save")}
        </Button>
      </div>
    </div>
  )
}
