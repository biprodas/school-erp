"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { parseAsInteger, useQueryState } from "nuqs"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type {
  Holiday,
  HolidayTemplateItemDto,
  HolidayTemplateResultDto,
} from "~/api/generated/model"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  holidayApplyBdTemplate,
  holidayCreate,
  holidayRemove,
  holidayUpdate,
  useHolidayFindAll,
} from "~/api/generated/tenant-holidays"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { displaySettingsQuery } from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { todayIn } from "~/lib/format"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { HOLIDAY_TYPES, holidaySchema, type HolidayForm } from "../schemas"
import { leaveDays } from "./leave-requests"

/** What the sheet opens with: a holiday to edit, or a new one's values. */
type Editing = { holiday: Holiday } | { values: HolidayForm }

const EMPTY: HolidayForm = {
  name: "",
  nameBn: "",
  type: "school",
  dateFrom: "",
  dateTo: "",
  classIds: [],
}

/**
 * `/app/attendance/holidays` (PRD 6.7): the school's holidays for a year,
 * by month. No attendance is taken on them (for the classes they cover).
 * The Bangladesh template adds the fixed-date government holidays; the
 * moon-dependent ones are listed to add once their dates are announced.
 */
export function Holidays() {
  const t = useTranslations("attendance.holidays")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const bn = useLocale() === "bn"
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const display = useQuery(displaySettingsQuery())
  const [thisYear] = useState(() =>
    Number(todayIn(display.data?.locale.timeZone).slice(0, 4))
  )
  const [yearParam, setYear] = useQueryState("year", parseAsInteger)
  const year = yearParam ?? thisYear

  const query = useHolidayFindAll({
    from: `${year}-01-01`,
    to: `${year}-12-31`,
    limit: 100,
  })
  const classes = useClassFindAll({ limit: 100 })
  const className = new Map(
    (classes.data?.items ?? []).map((c) => [c.id, c.name])
  )

  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<Holiday | null>(null)
  const [template, setTemplate] = useState<HolidayTemplateResultDto | null>(
    null
  )

  const apply = useMutation({
    mutationFn: () => holidayApplyBdTemplate({ year }),
    onSuccess: async (result) => {
      await invalidateApi(queryClient, "/api/holidays")
      setTemplate(result)
    },
    onError: (error) =>
      toast.add({
        title: ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })
  const remove = useMutation({
    mutationFn: (id: string) => holidayRemove(id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/holidays")
      setDeleting(null)
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
    },
  })

  const holidays = [...(query.data?.items ?? [])].sort((a, b) =>
    a.dateFrom.localeCompare(b.dateFrom)
  )
  const months = new Map<string, Holiday[]>()
  for (const h of holidays) {
    const key = h.dateFrom.slice(0, 7)
    months.set(key, [...(months.get(key) ?? []), h])
  }
  const nameOf = (h: { name: string; nameBn?: string | null }) =>
    (bn && h.nameBn) || h.name
  const mayEdit = can(permissions, "holidays:update")
  const mayDelete = can(permissions, "holidays:delete")

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("previousYear")}
            onClick={() => void setYear(year - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <h2 className="min-w-14 text-center text-lg font-medium tabular-nums">
            {f.plain(year)}
          </h2>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("nextYear")}
            onClick={() => void setYear(year + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <Can permission="holidays:create">
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Button
              variant="outline"
              disabled={apply.isPending}
              onClick={() => apply.mutate()}
            >
              {t("applyTemplate")}
            </Button>
            <Button onClick={() => setEditing({ values: EMPTY })}>
              <PlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          </div>
        </Can>
      </div>

      {query.isPending ? (
        <Skeleton className="h-64" />
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(query.error))}
        </p>
      ) : holidays.length === 0 ? (
        <div className="rounded-lg border p-6 text-center">
          <p className="font-medium">
            {t("emptyTitle", { year: f.plain(year) })}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("emptyDescription")}
          </p>
        </div>
      ) : (
        [...months].map(([month, items]) => (
          <section
            key={month}
            aria-labelledby={`month-${month}`}
            className="flex flex-col gap-2"
          >
            <h3
              id={`month-${month}`}
              className="text-sm font-medium text-muted-foreground"
            >
              {f.month(month)}
            </h3>
            <ul className="flex flex-col divide-y rounded-lg border bg-card">
              {items.map((h) => (
                <li key={h.id} className="flex items-start gap-3 p-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {h.dateFrom === h.dateTo
                        ? f.date(h.dateFrom)
                        : t("range", {
                            from: f.date(h.dateFrom),
                            to: f.date(h.dateTo),
                          })}
                      {h.dateFrom !== h.dateTo &&
                        ` · ${t("dayCount", { count: leaveDays(h.dateFrom, h.dateTo) })}`}
                    </span>
                    <span className="font-medium">{nameOf(h)}</span>
                    <span className="text-sm text-muted-foreground">
                      {h.classIds.length === 0
                        ? t("wholeSchool")
                        : h.classIds
                            .map((id) => className.get(id) ?? "–")
                            .join(", ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
                    <Badge variant="secondary">{t(`types.${h.type}`)}</Badge>
                    <span className="flex gap-1">
                      {mayEdit && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("editOf", { name: nameOf(h) })}
                          onClick={() => setEditing({ holiday: h })}
                        >
                          <PencilIcon />
                        </Button>
                      )}
                      {mayDelete && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("deleteOf", { name: nameOf(h) })}
                          onClick={() => {
                            remove.reset()
                            setDeleting(h)
                          }}
                        >
                          <Trash2Icon />
                        </Button>
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <HolidaySheet
        editing={editing}
        onOpenChange={(open) => !open && setEditing(null)}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? nameOf(deleting) : "" })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id)
        }}
      />
      <TemplateResult
        result={template}
        onClose={() => setTemplate(null)}
        onAdd={(item) => {
          setTemplate(null)
          setEditing({
            values: {
              ...EMPTY,
              name: item.name,
              nameBn: item.nameBn,
              type: item.type,
            },
          })
        }}
        nameOf={nameOf}
      />
    </div>
  )
}

/** What the template added, and the holidays still to date by hand. */
function TemplateResult({
  result,
  onClose,
  onAdd,
  nameOf,
}: {
  result: HolidayTemplateResultDto | null
  onClose: () => void
  onAdd: (item: HolidayTemplateItemDto) => void
  nameOf: (h: { name: string; nameBn?: string | null }) => string
}) {
  const t = useTranslations("attendance.holidays")
  const f = useSchoolFormat()
  return (
    <Dialog open={result !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("templateTitle")}</DialogTitle>
          <DialogDescription>
            {result &&
              t("templateDone", {
                created: result.created,
                skipped: result.skipped,
                year: f.plain(result.year),
              })}
          </DialogDescription>
        </DialogHeader>
        {result && result.toConfirm.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm">{t("toConfirm")}</p>
            <ul className="flex max-h-64 flex-col divide-y overflow-y-auto rounded-lg border">
              {result.toConfirm.map((item) => (
                <li
                  key={item.name}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="text-sm">{nameOf(item)}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={t("addDateOf", { name: nameOf(item) })}
                    onClick={() => onAdd(item)}
                  >
                    {t("addDate")}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>{t("done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const formOf = (h: Holiday): HolidayForm => ({
  name: h.name,
  nameBn: h.nameBn ?? "",
  type: h.type,
  dateFrom: h.dateFrom,
  dateTo: h.dateTo === h.dateFrom ? "" : h.dateTo,
  classIds: h.classIds,
})

function HolidaySheet({
  editing,
  onOpenChange,
}: {
  editing: Editing | null
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("attendance.holidays")
  const queryClient = useQueryClient()
  const classes = useClassFindAll({ limit: 100 })
  const holiday = editing && "holiday" in editing ? editing.holiday : null

  const sheet = useMutationForm({
    schema: holidaySchema,
    defaultValues: EMPTY,
    messages: { UNIQUE_VIOLATION: t("errors.duplicate") },
    submit: (form) => {
      const body = {
        name: form.name,
        nameBn: form.nameBn || null,
        type: form.type,
        dateFrom: form.dateFrom,
        dateTo: form.dateTo || form.dateFrom,
        classIds: form.classIds,
      }
      return holiday ? holidayUpdate(holiday.id, body) : holidayCreate(body)
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/holidays")
      toast.add({
        title: holiday ? t("saved") : t("added"),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (editing) {
      discard("holiday" in editing ? formOf(editing.holiday) : editing.values)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  const { register, control } = sheet.form

  return (
    <FormSheet
      open={editing !== null}
      onOpenChange={onOpenChange}
      title={holiday ? t("editTitle") : t("add")}
      description={t("sheetDescription")}
      form={sheet}
      submitLabel={holiday ? t("save") : t("add")}
    >
      <FormField
        id="holiday-name"
        label={t("name")}
        error={sheet.errorOf("name")}
      >
        <Input
          id="holiday-name"
          {...register("name")}
          {...ariaFor("holiday-name", sheet.errorOf("name"))}
        />
      </FormField>
      <FormField
        id="holiday-name-bn"
        label={t("nameBnOptional")}
        error={sheet.errorOf("nameBn")}
      >
        <Input
          id="holiday-name-bn"
          lang="bn"
          {...register("nameBn")}
          {...ariaFor("holiday-name-bn", sheet.errorOf("nameBn"))}
        />
      </FormField>
      <FormField id="holiday-type" label={t("type")}>
        <FormSelect id="holiday-type" control={control} name="type">
          {HOLIDAY_TYPES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`types.${value}`)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="holiday-from"
          label={t("from")}
          error={sheet.errorOf("dateFrom")}
        >
          <Input
            id="holiday-from"
            type="date"
            {...register("dateFrom")}
            {...ariaFor("holiday-from", sheet.errorOf("dateFrom"))}
          />
        </FormField>
        <FormField
          id="holiday-to"
          label={t("toOptional")}
          error={sheet.errorOf("dateTo")}
        >
          <Input
            id="holiday-to"
            type="date"
            {...register("dateTo")}
            {...ariaFor("holiday-to", sheet.errorOf("dateTo"))}
          />
        </FormField>
      </div>
      <Controller
        control={control}
        name="classIds"
        render={({ field }) => (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t("classes")}</legend>
            <p className="text-sm text-muted-foreground">{t("classesHint")}</p>
            <div className="grid grid-cols-2 gap-2">
              {(classes.data?.items ?? []).map((c) => {
                const id = `holiday-class-${c.id}`
                return (
                  <div key={c.id} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={field.value.includes(c.id)}
                      onCheckedChange={(checked) =>
                        field.onChange(
                          checked
                            ? [...field.value, c.id]
                            : field.value.filter((v) => v !== c.id)
                        )
                      }
                    />
                    <Label htmlFor={id} className="font-normal">
                      {c.name}
                    </Label>
                  </div>
                )
              })}
            </div>
          </fieldset>
        )}
      />
    </FormSheet>
  )
}
