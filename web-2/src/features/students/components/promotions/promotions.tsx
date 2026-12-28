"use client"

import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type { PromotionBatch } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  promotionCreate,
  usePromotionFindAll,
} from "~/api/generated/tenant-promotions"
import {
  columnHelper,
  DataTable,
  type DataTableColumn,
} from "~/components/data-table/data-table"
import { useListParams } from "~/components/data-table/use-list-params"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"
import { NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { ClassPicker, SessionPicker } from "~/features/pickers/pickers"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"

import { promotionSchema, type PromotionForm } from "../../schemas"
import { BatchStatusBadge } from "./batch-status"
import { PromotionBatchView } from "./promotion-batch"

const col = columnHelper<PromotionBatch>()

/**
 * `/app/students/promotions` (PRD 6.6): a class moves into the next
 * session as a batch. Build a draft, adjust students one by one, commit as
 * a job, and roll back within 24 hours. The batch open is in the URL
 * (`?batch=`).
 */
export function Promotions() {
  const [batchId, setBatchId] = useQueryState("batch", parseAsString)
  return batchId ? (
    <PromotionBatchView
      batchId={batchId}
      onClose={() => void setBatchId(null)}
    />
  ) : (
    <BatchList onOpen={(id) => void setBatchId(id)} />
  )
}

function BatchList({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTranslations("students.promotions")
  const f = useSchoolFormat()
  const [creating, setCreating] = useState(false)
  const list = useListParams({})
  const query = usePromotionFindAll(
    { page: list.page, limit: list.pageSize },
    { query: { placeholderData: keepPreviousData } }
  )

  const columns = [
    col.accessor((row) => row.schoolClass?.name ?? "", {
      id: "class",
      header: t("class"),
      enableHiding: false,
      cell: ({ row, getValue }) => (
        <button
          type="button"
          className="font-medium hover:underline"
          onClick={() => onOpen(row.original.id)}
        >
          {getValue()}
        </button>
      ),
    }),
    col.accessor((row) => row.fromYear?.name ?? "", {
      id: "from",
      header: t("from"),
    }),
    col.accessor((row) => row.toYear?.name ?? "", {
      id: "to",
      header: t("to"),
    }),
    col.accessor("status", {
      header: t("status"),
      cell: ({ getValue }) => <BatchStatusBadge status={getValue()} />,
    }),
    col.accessor((row) => row.committedAt ?? row.createdAt, {
      id: "when",
      header: t("when"),
      cell: ({ getValue }) => f.dateTime(getValue()),
    }),
  ] satisfies DataTableColumn<PromotionBatch>[]

  const add = (
    <Can permission="promotions:create">
      <Button onClick={() => setCreating(true)}>
        <PlusIcon data-icon="inline-start" />
        {t("newPromotion")}
      </Button>
    </Can>
  )

  return (
    <>
      <DataTable
        caption={t("caption")}
        columns={columns}
        data={query.data}
        getRowId={(row) => row.id}
        paging={list}
        isPending={query.isPending}
        isPlaceholderData={query.isPlaceholderData}
        error={query.error}
        onRetry={() => void query.refetch()}
        filtered={false}
        onClearFilters={list.clearFilters}
        empty={{
          title: t("emptyTitle"),
          description: t("emptyDescription"),
          action: add,
        }}
        toolbar={<div className="sm:ml-auto">{add}</div>}
      />
      <NewPromotionSheet
        open={creating}
        onOpenChange={setCreating}
        onCreated={onOpen}
      />
    </>
  )
}

function NewPromotionSheet({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (id: string) => void
}) {
  const t = useTranslations("students.promotions")
  const queryClient = useQueryClient()
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const empty = (): PromotionForm => ({
    fromYearId: current.data?.id ?? "",
    toYearId: "",
    classId: "",
    rollBy: "merit",
    shuffleSections: false,
  })

  const sheet = useMutationForm({
    schema: promotionSchema,
    defaultValues: empty(),
    submit: (form) =>
      promotionCreate({
        fromYearId: form.fromYearId,
        toYearId: form.toYearId,
        classId: form.classId,
        options: {
          rollBy: form.rollBy,
          shuffleSections: form.shuffleSections,
        },
      }),
    messages: {
      INVALID_TARGET_SESSION: t("errors.targetSession"),
      PROMOTION_EXISTS: t("errors.exists"),
      NO_NEXT_CLASS: t("errors.noNextClass"),
    },
    onSuccess: async (batch) => {
      await invalidateApi(queryClient, "/api/promotions")
      toast.add({ title: t("draftBuilt"), type: "success", timeout: 4000 })
      onOpenChange(false)
      onCreated(batch.id)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(empty())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { control } = sheet.form
  const picker = (
    name: "fromYearId" | "toYearId" | "classId",
    label: string,
    Picker: typeof SessionPicker
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Picker
          label={label}
          value={field.value || null}
          onChange={(id) => field.onChange(id ?? "")}
          error={sheet.errorOf(name)}
          required
        />
      )}
    />
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("newPromotion")}
      description={t("newDescription")}
      form={sheet}
      submitLabel={t("buildDraft")}
    >
      {picker("fromYearId", t("from"), SessionPicker)}
      {picker("classId", t("class"), ClassPicker)}
      {picker("toYearId", t("to"), SessionPicker)}
      <p className="-mt-2 text-sm text-muted-foreground">{t("toHint")}</p>
      <FormField id="promotion-roll" label={t("rollBy")}>
        <FormSelect id="promotion-roll" control={control} name="rollBy">
          {(["merit", "keep", "alphabetical"] as const).map((value) => (
            <NativeSelectOption key={value} value={value}>
              {t(`rollByOptions.${value}`)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <Controller
        control={control}
        name="shuffleSections"
        render={({ field }) => (
          <Label className="flex items-start gap-2 text-sm font-normal">
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              className="mt-0.5"
            />
            <span>{t("shuffleSections")}</span>
          </Label>
        )}
      />
    </FormSheet>
  )
}
