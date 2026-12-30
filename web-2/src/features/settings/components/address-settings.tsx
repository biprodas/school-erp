"use client"

import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"

import { orgSlugRename } from "~/api/generated/tenant-settings"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"
import { appConfig } from "~/config/app-config"
import { usePermissions } from "~/features/access/use-permissions"
import { SlugStatus } from "~/features/signup/components/slug-status"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { urlOnHost } from "~/lib/tenancy/hosts"
import {
  isReservedSlug,
  isValidSlug,
  SLUG_MAX_LENGTH,
} from "~/lib/tenancy/slugs"

import { useRefreshSettings } from "../use-settings-form"
import { useSchoolFormat } from "../use-school-format"
import { SettingsGroup, SettingsSection } from "./settings-parts"

/**
 * `/app/settings/address` (PRD 6.24): the school's web address. School
 * admins change it at most once in 30 days; the old one leads here for 12
 * months. Sign-ins belong to an address, so everyone signs in again.
 */
export function AddressSettings() {
  const t = useTranslations("settings.address")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings) => <Address slug={settings.organization.slug} />}
    </SettingsSection>
  )
}

function Address({ slug: current }: { slug: string }) {
  const t = useTranslations("settings.address")
  const tv = useTranslations("validation")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const { isAdmin } = usePermissions()
  const refresh = useRefreshSettings()
  const { rootDomain } = appConfig
  const host = `${current}.${rootDomain}`
  const suffix = `.${rootDomain}`
  const [slug, setSlug] = useState("")
  const [error, setError] = useState<string>()
  const [asking, setAsking] = useState(false)

  const rename = useMutation({
    mutationFn: () => orgSlugRename({ slug }),
    onSuccess: async () => {
      if (window.location.hostname === host) {
        window.location.assign(
          urlOnHost(window.location.origin, `${slug}.${rootDomain}`, "/login")
        )
        return
      }
      // On the school's own domain nothing moves.
      await refresh()
      setAsking(false)
      setSlug("")
      toast.add({ title: t("changed"), type: "success", timeout: 4000 })
    },
    onError: (failure) => {
      setAsking(false)
      setError(problem(failure))
    },
  })

  function problem(failure: unknown) {
    if (isApiError(failure)) {
      if (failure.code === "SLUG_TAKEN") return tv("slugTaken")
      if (failure.code === "SLUG_RESERVED") return tv("slugReserved")
      if (failure.code === "SLUG_CHANGE_TOO_SOON") {
        const { retryAfter } = failure.details
        return typeof retryAfter === "string"
          ? t("tooSoonUntil", { date: f.date(retryAfter) })
          : t("tooSoon")
      }
    }
    return ta(apiErrorMessage(failure))
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const issue = !slug
      ? tv("slugRequired")
      : !isValidSlug(slug)
        ? tv("slugInvalid")
        : isReservedSlug(slug)
          ? tv("slugReserved")
          : slug === current
            ? t("same")
            : undefined
    setError(issue)
    if (!issue) setAsking(true)
  }

  function change(next: string) {
    setSlug(next.toLowerCase().trim())
    setError(undefined)
  }

  return (
    <div className="flex flex-col gap-6">
      <SettingsGroup title={t("now")}>
        <p className="text-lg font-medium wrap-anywhere">{host}</p>
        {!isAdmin && (
          <p className="text-sm text-muted-foreground">{t("adminOnly")}</p>
        )}
      </SettingsGroup>
      {isAdmin && (
        <form onSubmit={onSubmit} noValidate>
          <SettingsGroup title={t("changeTitle")} hint={t("changeHint")}>
            <FormField id="address-slug" label={t("new")} error={error}>
              <div className="flex items-center gap-2">
                <Input
                  id="address-slug"
                  value={slug}
                  onChange={(event) => change(event.target.value)}
                  maxLength={SLUG_MAX_LENGTH}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  {...ariaFor("address-slug", error)}
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  {suffix}
                </span>
              </div>
            </FormField>
            {!error && slug !== current && (
              <SlugStatus slug={slug} rootDomain={rootDomain} onPick={change} />
            )}
            <Button type="submit" className="self-start">
              {t("change")}
            </Button>
          </SettingsGroup>
        </form>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("askTitle", { host: `${slug}.${rootDomain}` })}
        description={
          <span className="flex flex-col gap-2">
            <span>{t("askSignIn")}</span>
            <span>{t("askOld", { host })}</span>
            <span>{t("askOnce")}</span>
          </span>
        }
        confirmLabel={t("change")}
        pending={rename.isPending}
        onConfirm={() => rename.mutate()}
      />
    </div>
  )
}
