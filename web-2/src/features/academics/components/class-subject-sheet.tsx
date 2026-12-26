"use client"

import { useQueryClient } from "@tanstack/react-query"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import { Controller, useFieldArray, useWatch } from "react-hook-form"

import type { ClassSubject } from "~/api/generated/model"
import {
  classSubjectCreate,
  classSubjectUpdate,
} from "~/api/generated/tenant-class-subjects"
import { useSubjectGroupFindAll } from "~/api/generated/tenant-subject-groups"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { SubjectPicker } from "~/features/pickers/pickers"
import { invalidateApi } from "~/lib/api/invalidate"

import {
  CLASS_SUBJECT_TYPES,
  classSubjectSchema,
  COMPONENTS,
  optionalNumber,
  totalMarks,
  type ClassSubjectForm,
} from "../schemas"

const text = (value: number | null | undefined) =>
  value != null ? String(value) : ""

const formValues = (subject: ClassSubject | null): ClassSubjectForm => ({
  subjectId: subject?.subjectId ?? "",
  subjectType:
    (subject?.subjectType as ClassSubjectForm["subjectType"]) ?? "compulsory",
  subjectGroupId: subject?.subjectGroupId ?? "",
  weeklyClasses: text(subject?.weeklyClasses),
  fullMarks: subject?.components?.length ? "" : text(subject?.fullMarks),
  passMarks: text(subject?.passMarks),
  components: (subject?.components ?? []).map((c) => ({
    component:
      c.component as ClassSubjectForm["components"][number]["component"],
    fullMarks: String(c.fullMarks),
    passMarks: text(c.passMarks),
  })),
})

/**
 * Adds a subject to a class's curriculum for a session, or edits one:
 * how the class takes it, its group, weekly classes, and its assessed
 * parts with full and pass marks (saved in one request).
 */
export function ClassSubjectSheet({
  open,
  onOpenChange,
  classSubject,
  classId,
  className,
  academicYearId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  classSubject: ClassSubject | null
  classId: string
  className: string
  academicYearId: string
}) {
  const t = useTranslations("academics.curriculum")
  const queryClient = useQueryClient()
  const editing = classSubject !== null
  const groups = useSubjectGroupFindAll(
    { limit: 100, isActive: true },
    { query: { enabled: open } }
  )

  const sheet = useMutationForm({
    schema: classSubjectSchema,
    defaultValues: formValues(classSubject),
    submit: (values) => {
      const components = values.components.map((c, sortOrder) => ({
        component: c.component,
        fullMarks: Number(c.fullMarks),
        passMarks: optionalNumber(c.passMarks) ?? null,
        sortOrder,
      }))
      const fields = {
        subjectType: values.subjectType,
        subjectGroupId: values.subjectGroupId || null,
        weeklyClasses: optionalNumber(values.weeklyClasses),
        passMarks: optionalNumber(values.passMarks),
        ...(components.length
          ? {}
          : { fullMarks: optionalNumber(values.fullMarks) }),
      }
      return classSubject
        ? classSubjectUpdate(classSubject.id, { ...fields, components })
        : classSubjectCreate({
            ...fields,
            subjectGroupId: fields.subjectGroupId ?? undefined,
            classId,
            academicYearId,
            subjectId: values.subjectId,
            components,
          })
    },
    messages: {
      CLASS_SUBJECT_EXISTS: t("alreadyThere", { className }),
      COMPONENT_EXISTS: t("partRepeated"),
      INVALID_MARKS: t("passAboveFull"),
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/class-subjects")
      toast.add({
        title: editing ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(formValues(classSubject))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, classSubject])

  const { register, control } = sheet.form
  const parts = useFieldArray({ control, name: "components" })
  const watched = useWatch({ control }) as ClassSubjectForm
  const total = totalMarks({ ...formValues(null), ...watched })
  const usedParts = new Set((watched.components ?? []).map((c) => c.component))
  const nextPart = COMPONENTS.find((c) => !usedParts.has(c))

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing
          ? t("editTitle", {
              subject: classSubject.subject?.name ?? "",
              className,
            })
          : t("addTitle", { className })
      }
      description={t("formDescription")}
      form={sheet}
      submitLabel={editing ? t("save") : t("add")}
    >
      {!editing && (
        <Controller
          control={control}
          name="subjectId"
          render={({ field }) => (
            <SubjectPicker
              label={t("subject")}
              value={field.value || null}
              onChange={(id) => field.onChange(id ?? "")}
              error={sheet.errorOf("subjectId")}
            />
          )}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="cs-type" label={t("type")}>
          <NativeSelect id="cs-type" {...register("subjectType")}>
            {CLASS_SUBJECT_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {t(`types.${type}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="cs-group" label={t("groupOptional")}>
          <FormSelect id="cs-group" control={control} name="subjectGroupId">
            <NativeSelectOption value="">{t("noGroup")}</NativeSelectOption>
            {(groups.data?.items ?? []).map((group) => (
              <NativeSelectOption key={group.id} value={group.id}>
                {group.name}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        {t(`typeHints.${watched.subjectType ?? "compulsory"}`)}
      </p>
      <FormField
        id="cs-weekly"
        label={t("weeklyOptional")}
        error={sheet.errorOf("weeklyClasses")}
      >
        <Input
          id="cs-weekly"
          inputMode="numeric"
          autoComplete="off"
          {...register("weeklyClasses")}
          {...ariaFor("cs-weekly", sheet.errorOf("weeklyClasses"))}
        />
      </FormField>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">{t("parts")}</legend>
        <p className="text-sm text-muted-foreground">{t("partsHint")}</p>
        {parts.fields.map((part, index) => {
          const base = `components.${index}` as const
          const fullError = sheet.errorOf(`${base}.fullMarks`)
          const passError = sheet.errorOf(`${base}.passMarks`)
          const kindError = sheet.errorOf(`${base}.component`)
          return (
            <div
              key={part.id}
              className="grid grid-cols-[1fr_5rem_5rem_auto] items-end gap-2"
            >
              <FormField
                id={`cs-part-${index}`}
                label={t("part", { n: index + 1 })}
                error={kindError}
              >
                <NativeSelect
                  id={`cs-part-${index}`}
                  {...register(`${base}.component`)}
                  {...ariaFor(`cs-part-${index}`, kindError)}
                >
                  {COMPONENTS.map((kind) => (
                    <NativeSelectOption key={kind} value={kind}>
                      {t(`components.${kind}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField
                id={`cs-part-${index}-full`}
                label={t("full")}
                error={fullError}
              >
                <Input
                  id={`cs-part-${index}-full`}
                  inputMode="numeric"
                  autoComplete="off"
                  {...register(`${base}.fullMarks`)}
                  {...ariaFor(`cs-part-${index}-full`, fullError)}
                />
              </FormField>
              <FormField
                id={`cs-part-${index}-pass`}
                label={t("pass")}
                error={passError}
              >
                <Input
                  id={`cs-part-${index}-pass`}
                  inputMode="numeric"
                  autoComplete="off"
                  {...register(`${base}.passMarks`)}
                  {...ariaFor(`cs-part-${index}-pass`, passError)}
                />
              </FormField>
              <Button
                type="button"
                variant="ghost"
                size="icon"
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

      <div className="grid gap-4 sm:grid-cols-2">
        {parts.fields.length === 0 ? (
          <FormField
            id="cs-full"
            label={t("fullMarksOptional")}
            error={sheet.errorOf("fullMarks")}
          >
            <Input
              id="cs-full"
              inputMode="numeric"
              autoComplete="off"
              {...register("fullMarks")}
              {...ariaFor("cs-full", sheet.errorOf("fullMarks"))}
            />
          </FormField>
        ) : (
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">{t("total")}</span>
            <output className="flex h-10 items-center tabular-nums">
              {total ?? "—"}
            </output>
          </div>
        )}
        <FormField
          id="cs-pass"
          label={t("passMarksOptional")}
          error={sheet.errorOf("passMarks")}
        >
          <Input
            id="cs-pass"
            inputMode="numeric"
            autoComplete="off"
            {...register("passMarks")}
            {...ariaFor("cs-pass", sheet.errorOf("passMarks"))}
          />
        </FormField>
      </div>
    </FormSheet>
  )
}
