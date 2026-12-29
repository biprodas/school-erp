"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"

import type { ExamType } from "~/api/generated/model"
import {
  examTypeCreate,
  examTypeRemove,
  examTypeUpdate,
  useExamTypeFindAll,
} from "~/api/generated/tenant-exams"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { examTypeSchema, weightValue, type ExamTypeForm } from "../schemas"

/** The school's kinds of exam, each with its usual weight. */
export function ExamTypesSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("exams.types")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()
  const types = useExamTypeFindAll({ query: { enabled: open } })
  const [form, setForm] = useState<{ open: boolean; type: ExamType | null }>({
    open: false,
    type: null,
  })
  const [deleting, setDeleting] = useState<ExamType | null>(null)
  const remove = useMutation({
    mutationFn: (type: ExamType) => examTypeRemove(type.id),
    onSuccess: async () => {
      // Exams of the type stay, without one.
      await invalidateApi(queryClient, "/api/exam-types", "/api/exams")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {types.isPending ? (
              <div role="status" aria-label={t("loading")}>
                <Skeleton className="h-24" />
              </div>
            ) : types.error ? (
              <p role="alert" className="text-sm text-destructive">
                {ta(apiErrorMessage(types.error))}
              </p>
            ) : types.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("none")}</p>
            ) : (
              <ul
                aria-label={t("title")}
                className="flex flex-col divide-y rounded-lg border"
              >
                {types.data.map((type) => (
                  <li key={type.id} className="flex items-center gap-1 p-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{type.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {t("weightOf", {
                          weight: f.percent(type.defaultWeight),
                        })}
                      </span>
                    </span>
                    {can("exams:update") && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("editOf", { name: type.name })}
                        onClick={() => setForm({ open: true, type })}
                      >
                        <PencilIcon />
                      </Button>
                    )}
                    {can("exams:delete") && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("deleteOf", { name: type.name })}
                        onClick={() => {
                          remove.reset()
                          setDeleting(type)
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {can("exams:create") && (
              <Button
                variant="outline"
                className="self-start"
                onClick={() => setForm({ open: true, type: null })}
              >
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <TypeForm
        open={form.open}
        onOpenChange={(next) => setForm((s) => ({ ...s, open: next }))}
        type={form.type}
        nextOrder={types.data?.length ?? 0}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null)
        }}
        title={t("deleteTitle", { name: deleting?.name ?? "" })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </>
  )
}

const typeValues = (type: ExamType | null): ExamTypeForm => ({
  name: type?.name ?? "",
  weight: String(type?.defaultWeight ?? 100),
})

function TypeForm({
  open,
  onOpenChange,
  type,
  nextOrder,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  type: ExamType | null
  /** New types go to the end of the list. */
  nextOrder: number
}) {
  const t = useTranslations("exams.types")
  const queryClient = useQueryClient()
  const sheet = useMutationForm({
    schema: examTypeSchema,
    defaultValues: typeValues(type),
    submit: (values) => {
      const body = {
        name: values.name,
        defaultWeight: weightValue(values.weight),
      }
      return type
        ? examTypeUpdate(type.id, body)
        : examTypeCreate({ ...body, sortOrder: nextOrder })
    },
    messages: { EXAM_TYPE_EXISTS: t("nameTaken") },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/exam-types", "/api/exams")
      toast.add({
        title: type ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(typeValues(type))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={type ? t("editTitle", { name: type.name }) : t("add")}
      description={t("formDescription")}
      form={sheet}
      submitLabel={type ? t("save") : t("addConfirm")}
    >
      <FormField id="type-name" label={t("name")} error={sheet.errorOf("name")}>
        <Input
          id="type-name"
          autoComplete="off"
          placeholder={t("namePlaceholder")}
          {...sheet.form.register("name")}
          {...ariaFor("type-name", sheet.errorOf("name"))}
        />
      </FormField>
      <FormField
        id="type-weight"
        label={t("weight")}
        error={sheet.errorOf("weight")}
      >
        <Input
          id="type-weight"
          inputMode="decimal"
          autoComplete="off"
          {...sheet.form.register("weight")}
          {...ariaFor("type-weight", sheet.errorOf("weight"))}
        />
      </FormField>
    </FormSheet>
  )
}
