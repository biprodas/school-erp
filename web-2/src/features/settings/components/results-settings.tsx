"use client"

import { PlusIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { Controller, useFieldArray } from "react-hook-form"

import { settingsUpdateResults } from "~/api/generated/tenant-settings"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { Button } from "~/components/ui/button"
import { FieldDescription } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import type { SchoolSettings } from "../api"
import { useSettingsForm } from "../use-settings-form"
import {
  MAX_SIGNATURES,
  resultsPatch,
  resultsSchema,
  resultsValues,
  TIE_BREAKERS,
} from "../workflow-forms"
import {
  SaveBar,
  SettingsGroup,
  SettingsSection,
  SwitchRow,
} from "./settings-parts"

/** `/app/settings/results` (PRD 6.9): approval, positions, report cards. */
export function ResultsSettings() {
  const t = useTranslations("settings.results")
  return (
    <SettingsSection crumb={t("title")}>
      {(settings, editable) => (
        <ResultsFields saved={settings.results} editable={editable} />
      )}
    </SettingsSection>
  )
}

function ResultsFields({
  saved,
  editable,
}: {
  saved: SchoolSettings["results"]
  editable: boolean
}) {
  const t = useTranslations("settings.results")
  const tl = useTranslations("common.languages")
  const f = useSchoolFormat()
  const form = useSettingsForm({
    schema: resultsSchema,
    saved: resultsValues(saved),
    submit: (values) => settingsUpdateResults(resultsPatch(values)),
  })
  const { control, register } = form.form
  const lines = useFieldArray({ control, name: "signatures" })

  const flag = (
    name: "verifyStep" | "showPosition" | "showAttendance" | "showRemarks",
    hint?: string
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <SwitchRow
          label={t(name)}
          hint={hint}
          checked={field.value}
          onChange={field.onChange}
          disabled={!editable}
        />
      )}
    />
  )

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("title")}
      className="flex flex-col gap-6"
    >
      <fieldset disabled={!editable} className="flex flex-col gap-6">
        <SettingsGroup title={t("approvalTitle")}>
          {flag("verifyStep", t("verifyStepHint"))}
        </SettingsGroup>

        <SettingsGroup title={t("positionTitle")} hint={t("positionHint")}>
          <Controller
            control={control}
            name="tieBreakers"
            render={({ field }) => {
              const free = TIE_BREAKERS.filter((k) => !field.value.includes(k))
              return (
                <>
                  <ol
                    aria-label={t("positionTitle")}
                    className="flex flex-col gap-2"
                  >
                    {field.value.map((key, i) => {
                      const place = t("place", { number: f.number(i + 1) })
                      return (
                        <li key={i} className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className="w-5 shrink-0 text-sm text-muted-foreground tabular-nums"
                          >
                            {f.number(i + 1)}
                          </span>
                          <NativeSelect
                            aria-label={place}
                            className="min-w-0 grow sm:max-w-80"
                            value={key}
                            onChange={(event) =>
                              field.onChange(
                                field.value.map((k, j) =>
                                  j === i ? event.target.value : k
                                )
                              )
                            }
                          >
                            {TIE_BREAKERS.map((option) => (
                              <NativeSelectOption
                                key={option}
                                value={option}
                                disabled={
                                  option !== key && !free.includes(option)
                                }
                              >
                                {t(`tieBreakers.${option}`)}
                              </NativeSelectOption>
                            ))}
                          </NativeSelect>
                          {editable && field.value.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t("removeItem", { name: place })}
                              onClick={() =>
                                field.onChange(
                                  field.value.filter((_, j) => j !== i)
                                )
                              }
                            >
                              <XIcon />
                            </Button>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                  {editable && free.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="self-start"
                      onClick={() => field.onChange([...field.value, free[0]])}
                    >
                      <PlusIcon />
                      {t("addTieBreaker")}
                    </Button>
                  )}
                </>
              )
            }}
          />
          <FieldDescription>{t("positionNote")}</FieldDescription>
        </SettingsGroup>

        <SettingsGroup title={t("cardTitle")} hint={t("cardHint")}>
          <FormField id="results-language" label={t("language")}>
            <FormSelect id="results-language" control={control} name="language">
              {(["en", "bn"] as const).map((language) => (
                <NativeSelectOption key={language} value={language}>
                  {tl(language)}
                </NativeSelectOption>
              ))}
            </FormSelect>
          </FormField>
          {flag("showPosition", t("showPositionHint"))}
          {flag("showAttendance")}
          {flag("showRemarks")}
        </SettingsGroup>

        <SettingsGroup title={t("signaturesTitle")} hint={t("signaturesHint")}>
          {lines.fields.map((line, i) => {
            const id = `results-signature-${i}`
            const error = form.errorOf(`signatures.${i}.label`)
            const number = f.number(i + 1)
            return (
              <div
                key={line.id}
                role="group"
                aria-label={t("line", { number })}
                className="grid grid-cols-[1fr_auto] items-start gap-3 sm:grid-cols-[1fr_1fr_auto]"
              >
                <FormField id={id} label={t("line", { number })} error={error}>
                  <Input
                    id={id}
                    {...register(`signatures.${i}.label`)}
                    {...ariaFor(id, error)}
                  />
                </FormField>
                <div className="col-start-1 sm:col-start-2 sm:row-start-1">
                  <FormField id={`${id}-signer`} label={t("signer")}>
                    <FormSelect
                      id={`${id}-signer`}
                      control={control}
                      name={`signatures.${i}.signer`}
                    >
                      {(["", "principal", "exam_controller"] as const).map(
                        (signer) => (
                          <NativeSelectOption key={signer} value={signer}>
                            {t(`signers.${signer || "hand"}`)}
                          </NativeSelectOption>
                        )
                      )}
                    </FormSelect>
                  </FormField>
                </div>
                {editable && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="col-start-2 row-start-1 mt-7 sm:col-start-3"
                    aria-label={t("removeItem", {
                      name: t("line", { number }),
                    })}
                    onClick={() => lines.remove(i)}
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
            )
          })}
          {editable && lines.fields.length < MAX_SIGNATURES && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => lines.append({ label: "", signer: "" })}
            >
              <PlusIcon />
              {t("addLine")}
            </Button>
          )}
        </SettingsGroup>
      </fieldset>
      <SaveBar form={form} />
    </form>
  )
}
