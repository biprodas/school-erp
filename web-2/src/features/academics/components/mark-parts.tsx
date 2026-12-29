"use client"

import { PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import {
  useFieldArray,
  useWatch,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form"

import { ariaFor, FormField } from "~/components/forms/form-field"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"

import { COMPONENTS, type MarkPartForm } from "../schemas"

/**
 * The assessed parts of a subject (CQ, MCQ, …) with their full and pass
 * marks: the `components` array of a curriculum or exam subject form.
 */
export function MarkParts<
  F extends FieldValues & { components: MarkPartForm[] },
  Output,
>({
  id,
  form,
  errorOf,
  hint,
  required = false,
}: {
  /** Prefix of the fields' ids. */
  id: string
  form: UseFormReturn<F, unknown, Output>
  errorOf: (name: Path<F>) => string | undefined
  hint?: string
  /** Keeps the last part from being removed. */
  required?: boolean
}) {
  "use no memo" // reads react-hook-form's mutable errors (use-mutation-form)
  const t = useTranslations("academics.curriculum")
  // Only `components` is touched here, whatever else the form holds.
  const { control, register } = form as unknown as UseFormReturn<{
    components: MarkPartForm[]
  }>
  const error = (name: string) => errorOf(name as Path<F>)
  const parts = useFieldArray({ control, name: "components" })
  const watched = useWatch({ control, name: "components" })
  const used = new Set((watched ?? []).map((c) => c.component))
  const nextPart = COMPONENTS.find((c) => !used.has(c))

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">{t("parts")}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {parts.fields.map((part, index) => {
        const base = `components.${index}` as const
        const fullError = error(`${base}.fullMarks`)
        const passError = error(`${base}.passMarks`)
        const kindError = error(`${base}.component`)
        return (
          <div
            key={part.id}
            className="grid grid-cols-[1fr_5rem_5rem_auto] items-end gap-2"
          >
            <FormField
              id={`${id}-part-${index}`}
              label={t("part", { n: index + 1 })}
              error={kindError}
            >
              <NativeSelect
                id={`${id}-part-${index}`}
                {...register(`${base}.component`)}
                {...ariaFor(`${id}-part-${index}`, kindError)}
              >
                {COMPONENTS.map((kind) => (
                  <NativeSelectOption key={kind} value={kind}>
                    {t(`components.${kind}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField
              id={`${id}-part-${index}-full`}
              label={t("full")}
              error={fullError}
            >
              <Input
                id={`${id}-part-${index}-full`}
                inputMode="numeric"
                autoComplete="off"
                {...register(`${base}.fullMarks`)}
                {...ariaFor(`${id}-part-${index}-full`, fullError)}
              />
            </FormField>
            <FormField
              id={`${id}-part-${index}-pass`}
              label={t("pass")}
              error={passError}
            >
              <Input
                id={`${id}-part-${index}-pass`}
                inputMode="numeric"
                autoComplete="off"
                {...register(`${base}.passMarks`)}
                {...ariaFor(`${id}-part-${index}-pass`, passError)}
              />
            </FormField>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={required && parts.fields.length === 1}
              aria-label={t("removePart", { n: index + 1 })}
              onClick={() => parts.remove(index)}
            >
              <Trash2Icon />
            </Button>
          </div>
        )
      })}
      {nextPart && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() =>
            parts.append({
              component: nextPart,
              fullMarks: "",
              passMarks: "",
            })
          }
        >
          <PlusIcon data-icon="inline-start" />
          {t("addPart")}
        </Button>
      )}
    </fieldset>
  )
}
