"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { NotificationTemplateDto } from "~/api/generated/model"
import {
  communicationReset,
  useCommunicationTemplates,
} from "~/api/generated/tenant-notifications"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { displaySettingsQuery } from "~/features/settings/api"
import { isLocale, LOCALES } from "~/i18n/config"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { KINDS } from "../templates"
import { TemplateFormSheet } from "./template-form"

const TEMPLATES = "/api/notification-templates"

/**
 * `/app/communication/templates` (PRD 6.13): each notification's text in
 * the app and by email, one language at a time (`?language=`, the
 * school's own at first, since messages go out in that one). A school
 * rewrites a text or goes back to the default.
 */
export function MessageTemplates() {
  const t = useTranslations("communication.templates")
  const tk = useTranslations("communication.log.kinds")
  const tl = useTranslations("common.languages")
  const ta = useTranslations("apiErrors")
  const td = useTranslations("dataTable")
  const mayManage = allows(usePermissions(), {
    permission: "communication:manage",
  })
  const queryClient = useQueryClient()
  const display = useQuery(displaySettingsQuery())
  const stored = display.data?.locale.language
  const schoolLanguage = isLocale(stored) ? stored : "en"
  const [chosen, setChosen] = useQueryState(
    "language",
    parseAsStringLiteral(LOCALES)
  )
  const language = chosen ?? schoolLanguage
  const query = useCommunicationTemplates({ query: { enabled: mayManage } })
  const [editing, setEditing] = useState<NotificationTemplateDto | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [resetting, setResetting] = useState<NotificationTemplateDto | null>(
    null
  )
  const reset = useMutation({
    mutationFn: (id: string) => communicationReset(id),
    onSuccess: async () => {
      await invalidateApi(queryClient, TEMPLATES)
      setResetting(null)
      toast.add({ title: t("resetDone"), type: "success", timeout: 4000 })
    },
  })

  if (!mayManage) return <NoAccess />

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="template-language">{t("language")}</Label>
        <NativeSelect
          id="template-language"
          className="w-full sm:w-56"
          value={language}
          aria-describedby="template-language-note"
          onChange={(event) => {
            const next = event.target.value
            if (isLocale(next)) {
              void setChosen(next === schoolLanguage ? null : next)
            }
          }}
        >
          {LOCALES.map((locale) => (
            <NativeSelectOption key={locale} value={locale} lang={locale}>
              {tl(locale)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <p
          id="template-language-note"
          className="text-sm text-muted-foreground"
        >
          {t(language === schoolLanguage ? "languageNote" : "otherLanguage", {
            language: tl(schoolLanguage),
          })}
        </p>
      </div>
      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p className="text-destructive">{ta(apiErrorMessage(query.error))}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {td("retry")}
          </Button>
        </div>
      ) : !query.data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {KINDS.map((kind) => (
            <Skeleton key={kind} className="h-64" />
          ))}
        </div>
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {KINDS.map((kind) => {
            const texts = query.data.filter(
              (row) => row.key === kind && row.locale === language
            )
            const upcoming = texts.some((row) => row.upcoming)
            return (
              <li key={kind}>
                <Card>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                      <h2>{tk(kind)}</h2>
                      {upcoming && (
                        <Badge variant="outline">{t("upcoming")}</Badge>
                      )}
                    </CardTitle>
                    {upcoming && (
                      <CardDescription>{t("upcomingHint")}</CardDescription>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-col divide-y">
                    {texts.map((template) => (
                      <TemplateText
                        key={template.channel}
                        template={template}
                        onEdit={() => {
                          setEditing(template)
                          setFormOpen(true)
                        }}
                        onReset={() => {
                          reset.reset()
                          setResetting(template)
                        }}
                      />
                    ))}
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <TemplateFormSheet
          key={`${editing.key} ${editing.channel} ${editing.locale} ${editing.subject} ${editing.body}`}
          template={editing}
          open={formOpen}
          onOpenChange={setFormOpen}
          onSaved={() => invalidateApi(queryClient, TEMPLATES)}
        />
      )}
      <ConfirmDialog
        open={resetting !== null}
        onOpenChange={(open) => !open && setResetting(null)}
        title={t("resetTitle")}
        description={
          resetting ? (
            <>
              {t("resetDescription")}
              <span
                lang={resetting.locale}
                className="mt-2 block break-words whitespace-pre-line text-foreground"
              >
                <span className="block font-medium">
                  {resetting.defaultSubject}
                </span>
                {resetting.defaultBody}
              </span>
            </>
          ) : null
        }
        confirmLabel={t("reset")}
        pending={reset.isPending}
        error={reset.error ? ta(apiErrorMessage(reset.error)) : null}
        onConfirm={() => {
          if (resetting?.id) reset.mutate(resetting.id)
        }}
      />
    </div>
  )
}

/** One channel's text as written, with its placeholders. */
function TemplateText({
  template,
  onEdit,
  onReset,
}: {
  template: NotificationTemplateDto
  onEdit: () => void
  onReset: () => void
}) {
  const t = useTranslations("communication.templates")
  const tk = useTranslations("communication.log.kinds")
  const channel = t(`channels.${template.channel}`)
  const names = { name: tk(template.key), channel }

  return (
    <section
      aria-label={channel}
      className="flex flex-col gap-2 py-4 text-sm first:pt-0 last:pb-0"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-muted-foreground">{channel}</h3>
        <Badge variant={template.id ? "default" : "secondary"}>
          {template.id ? t("own") : t("default")}
        </Badge>
        {!template.enabled && <Badge variant="outline">{t("off")}</Badge>}
      </div>
      {!template.enabled && (
        <p className="text-muted-foreground">{t("offHint")}</p>
      )}
      <div lang={template.locale} className="break-words">
        <p className="font-medium">{template.subject}</p>
        <p className="whitespace-pre-line">{template.body}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          aria-label={t("editLabel", names)}
          onClick={onEdit}
        >
          {t("edit")}
        </Button>
        {template.id && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("resetLabel", names)}
            onClick={onReset}
          >
            {t("reset")}
          </Button>
        )}
      </div>
    </section>
  )
}
