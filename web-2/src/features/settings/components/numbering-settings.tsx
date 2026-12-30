"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller, useWatch } from "react-hook-form"

import { settingsUpdateNumbering } from "~/api/generated/tenant-settings"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { toast } from "~/components/ui/toast"

import { settingsKeys, type SchoolSettings } from "../api"
import {
  exampleNumber,
  NUMBERS,
  patternProblem,
  patternSchema,
  restarts,
  tokensFor,
  type NumberKey,
  type Token,
} from "../numbering"
import { useSchoolToday } from "../use-school-today"
import { SettingsSection, SwitchRow } from "./settings-parts"

type Numbering = SchoolSettings["numbering"]

/** `/app/settings/numbering` (PRD 6.24): how the school's numbers read. */
export function NumberingSettings() {
  const t = useTranslations("settings.numbering")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <Numbers saved={settings.numbering} editable={editable} />
      )}
    </SettingsSection>
  )
}

function Numbers({ saved, editable }: { saved: Numbering; editable: boolean }) {
  const t = useTranslations("settings.numbering")
  const today = useSchoolToday()
  const [sheet, setSheet] = useState<{ key: NumberKey; open: boolean }>({
    key: "studentId",
    open: false,
  })

  return (
    <>
      <ul
        aria-label={t("title")}
        className="flex max-w-3xl flex-col divide-y rounded-xl border bg-card"
      >
        {NUMBERS.map((key) => (
          <li key={key} className="flex items-center gap-4 p-4">
            <div className="flex min-w-0 grow flex-col gap-1 sm:flex-row sm:items-baseline">
              <div className="flex flex-col sm:w-56 sm:shrink-0">
                <span className="font-medium">{t(`numbers.${key}`)}</span>
                {key === "studentId" && saved.allowManualStudentId && (
                  <span className="text-sm text-muted-foreground">
                    {t("canBeTyped")}
                  </span>
                )}
              </div>
              <span className="text-lg wrap-anywhere tabular-nums">
                {exampleNumber(saved[key], today)}
              </span>
            </div>
            {editable && (
              <Button
                variant="outline"
                size="sm"
                aria-label={t("changeOf", { name: t(`numbers.${key}`) })}
                onClick={() => setSheet({ key, open: true })}
              >
                {t("change")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <PatternSheet
        key={sheet.key}
        number={sheet.key}
        saved={saved}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
      />
    </>
  )
}

function PatternSheet({
  number,
  saved,
  open,
  onOpenChange,
}: {
  number: NumberKey
  saved: Numbering
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("settings.numbering")
  const ts = useTranslations("settings")
  const queryClient = useQueryClient()
  const today = useSchoolToday()
  const start = {
    pattern: saved[number],
    allowManual: saved.allowManualStudentId,
  }
  const sheet = useMutationForm({
    schema: patternSchema(number),
    defaultValues: start,
    submit: ({ pattern, allowManual }) =>
      settingsUpdateNumbering({
        [number]: pattern,
        ...(number === "studentId" && { allowManualStudentId: allowManual }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: settingsKeys.all })
      onOpenChange(false)
      toast.add({ title: ts("saved"), type: "success", timeout: 4000 })
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(start)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, saved])

  const { register, control, setValue, getValues } = sheet.form
  const pattern = useWatch({ control, name: "pattern" })
  const usable = patternProblem(pattern, number) === null

  /** Puts a part where the cursor is, and the cursor after it. */
  function insert(token: Token) {
    const input = document.getElementById("number-pattern") as HTMLInputElement
    const text = getValues("pattern")
    const from = input.selectionStart ?? text.length
    const to = input.selectionEnd ?? from
    setValue("pattern", text.slice(0, from) + token + text.slice(to), {
      shouldDirty: true,
      shouldValidate: true,
    })
    input.focus()
    input.setSelectionRange(from + token.length, from + token.length)
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t(`numbers.${number}`)}
      description={t("sheetHint")}
      form={sheet}
      submitLabel={ts("save")}
    >
      <div className="flex flex-col gap-1 rounded-lg bg-muted/60 p-4">
        <span className="text-sm text-muted-foreground">{t("example")}</span>
        <output
          htmlFor="number-pattern"
          className="text-2xl font-medium wrap-anywhere tabular-nums"
        >
          {usable ? exampleNumber(pattern.trim(), today) : t("noExample")}
        </output>
      </div>
      <FormField
        id="number-pattern"
        label={t("pattern")}
        error={sheet.errorOf("pattern")}
      >
        <Input
          id="number-pattern"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="font-mono"
          {...register("pattern")}
          {...ariaFor("number-pattern", sheet.errorOf("pattern"))}
        />
      </FormField>
      <div
        role="group"
        aria-labelledby="number-parts"
        className="flex flex-col gap-2"
      >
        <span id="number-parts" className="text-sm font-medium">
          {t("parts")}
        </span>
        <div className="flex flex-wrap gap-2">
          {tokensFor(number).map((token) => (
            <Button
              key={token}
              type="button"
              variant="outline"
              size="sm"
              // Keeps the cursor in the field: leaving it would check the
              // pattern, and the error line would move this button away.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(token)}
            >
              {t(`tokens.${tokenKey(token)}`)}
              <span aria-hidden className="text-muted-foreground tabular-nums">
                {exampleNumber(token, today)}
              </span>
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{t("digitsHint")}</p>
      </div>
      <p className="text-sm text-muted-foreground">
        {restarts(number, pattern) ? t("restarts") : t("goesOn")}
      </p>
      {number === "studentId" && (
        <Controller
          control={control}
          name="allowManual"
          render={({ field }) => (
            <SwitchRow
              label={t("allowManual")}
              hint={t("allowManualHint")}
              checked={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
    </FormSheet>
  )
}

const TOKEN_KEYS = {
  "{YYYY}": "year",
  "{YY}": "shortYear",
  "{MM}": "month",
  "{CLASS}": "class",
  "{SEQ:4}": "sequence",
} as const
const tokenKey = (token: Token) => TOKEN_KEYS[token]
