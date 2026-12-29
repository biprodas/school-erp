"use client"

import { useTranslations } from "next-intl"
import { useRef } from "react"
import { useWatch } from "react-hook-form"

import type { NotificationTemplateDto } from "~/api/generated/model"
import { communicationSave } from "~/api/generated/tenant-notifications"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"

import {
  previewText,
  templateSchema,
  type TemplateVariable,
} from "../templates"

const FIELD_IDS = {
  subject: "template-subject",
  body: "template-body",
} as const
type FieldName = keyof typeof FIELD_IDS

const placeholder = (variable: string) => `{${variable}}`

/**
 * Rewrites one notification's text. Placeholders are buttons that put
 * themselves where the writer was typing, and the preview shows the
 * result with made-up details.
 */
export function TemplateFormSheet({
  template,
  open,
  onOpenChange,
  onSaved,
}: {
  template: NotificationTemplateDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => Promise<void>
}) {
  const t = useTranslations("communication.templates")
  const tk = useTranslations("communication.log.kinds")
  const tl = useTranslations("common.languages")
  const tv = useTranslations("validation")
  const { key, channel, locale } = template
  /** The field typed in last. */
  const lastField = useRef<FieldName>("body")

  const sheet = useMutationForm({
    schema: templateSchema(template.variables),
    defaultValues: { subject: template.subject, body: template.body },
    submit: ({ subject, body }) =>
      communicationSave({ key, channel, locale, subject, body }),
    messages: { UNKNOWN_PLACEHOLDER: tv("unknownPlaceholder") },
    onSuccess: async () => {
      onOpenChange(false)
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
      await onSaved()
    },
  })
  const { register, control, setValue } = sheet.form
  const [subject, body] = useWatch({ control, name: ["subject", "body"] })

  function insert(variable: string) {
    const name = lastField.current
    const field = document.getElementById(FIELD_IDS[name]) as
      HTMLInputElement | HTMLTextAreaElement
    const start = field.selectionStart ?? field.value.length
    const end = field.selectionEnd ?? start
    const text = placeholder(variable)
    setValue(
      name,
      field.value.slice(0, start) + text + field.value.slice(end),
      {
        shouldDirty: true,
        shouldValidate: !!sheet.errorOf(name),
      }
    )
    field.focus()
    field.setSelectionRange(start + text.length, start + text.length)
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("editTitle", { name: tk(key) })}
      description={t("editDescription", {
        channel: t(`channels.${channel}`),
        language: tl(locale),
      })}
      form={sheet}
      submitLabel={t("save")}
    >
      <FormField
        id={FIELD_IDS.subject}
        label={channel === "email" ? t("subjectEmail") : t("subject")}
        error={sheet.errorOf("subject")}
      >
        <Input
          id={FIELD_IDS.subject}
          lang={locale}
          autoComplete="off"
          maxLength={200}
          onFocus={() => {
            lastField.current = "subject"
          }}
          {...register("subject")}
          {...ariaFor(FIELD_IDS.subject, sheet.errorOf("subject"))}
        />
      </FormField>
      <FormField
        id={FIELD_IDS.body}
        label={t("body")}
        error={sheet.errorOf("body")}
      >
        <Textarea
          id={FIELD_IDS.body}
          lang={locale}
          rows={5}
          maxLength={2000}
          onFocus={() => {
            lastField.current = "body"
          }}
          {...register("body")}
          {...ariaFor(FIELD_IDS.body, sheet.errorOf("body"))}
        />
      </FormField>
      <div
        role="group"
        aria-labelledby="template-placeholders"
        aria-describedby="template-placeholders-hint"
        className="flex flex-col gap-2 text-sm"
      >
        <p id="template-placeholders" className="font-medium">
          {t("placeholders")}
        </p>
        <p id="template-placeholders-hint" className="text-muted-foreground">
          {t("placeholdersHint")}
        </p>
        <ul className="flex flex-wrap gap-2">
          {template.variables.map((variable) => (
            <li key={variable}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => insert(variable)}
              >
                {t(`variables.${variable as TemplateVariable}`)}
                <span className="text-xs text-muted-foreground">
                  {placeholder(variable)}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <section
        aria-labelledby="template-preview"
        className="flex flex-col gap-2 text-sm"
      >
        <h3 id="template-preview" className="font-medium">
          {t("preview")}
          <span className="font-normal text-muted-foreground">
            {" · "}
            {t("previewHint")}
          </span>
        </h3>
        <div
          lang={locale}
          className="rounded-lg border bg-muted/40 p-3 break-words"
        >
          <p className="font-medium">{previewText(subject, locale)}</p>
          <p className="whitespace-pre-line">{previewText(body, locale)}</p>
        </div>
      </section>
    </FormSheet>
  )
}
