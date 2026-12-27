"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ArrowRightIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type { Section, StudentEnrollment } from "~/api/generated/model"
import {
  enrollmentTransfer,
  useEnrollmentTransfers,
} from "~/api/generated/tenant-enrollments"
import { useSectionFindAll } from "~/api/generated/tenant-sections"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"

import { transferSchema, type TransferForm } from "../../profile-schemas"
import { DetailList, Panel, TabState } from "./profile-bits"

/**
 * The student's section this session, a move to another section of the
 * same class (a transfer, kept as history and in the audit log), and the
 * moves made so far. Changing class or session is a promotion, not this.
 */
export function TransfersTab({
  enrollment,
}: {
  enrollment: StudentEnrollment
}) {
  const t = useTranslations("students.profile")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const history = useEnrollmentTransfers(enrollment.id)
  const transfers = history.data ?? []
  const [moving, setMoving] = useState(false)
  const active = enrollment.status === "active"

  return (
    <div className="flex flex-col gap-6">
      <Panel
        id="section-heading"
        title={t("currentSection")}
        actions={
          can(permissions, "enrollments:update") &&
          active && (
            <Button size="sm" onClick={() => setMoving(true)}>
              {t("moveSection")}
            </Button>
          )
        }
      >
        <DetailList
          items={[
            [t("session"), enrollment.academicYear?.name],
            [
              t("class"),
              t("placement", {
                className: enrollment.schoolClass?.name ?? "",
                section: enrollment.section?.name ?? "",
              }),
            ],
            [t("shift"), enrollment.section?.shift?.name],
            [t("rollLabel"), enrollment.rollNo],
          ]}
        />
        {!active && (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("notActiveForTransfer")}
          </p>
        )}
      </Panel>

      <Panel id="transfers-heading" title={t("transferHistory")}>
        <TabState query={history} empty={transfers.length === 0}>
          {t("noTransfers")}
        </TabState>
        {transfers.length > 0 && (
          <ol className="flex flex-col gap-3">
            {transfers.map((change) => (
              <li key={change.id} className="flex flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-muted-foreground">
                    {f.date(change.effectiveDate)}
                  </span>
                  <span>{change.fromSection?.name}</span>
                  <ArrowRightIcon aria-hidden className="size-4" />
                  <span className="sr-only">{t("movedTo")}</span>
                  <span className="font-medium">{change.toSection?.name}</span>
                  {change.fromRollNo && (
                    <span className="text-muted-foreground">
                      {t("previousRoll", { roll: change.fromRollNo })}
                    </span>
                  )}
                </p>
                {change.reason && <p className="text-sm">{change.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <TransferSheet
        open={moving}
        onOpenChange={setMoving}
        enrollment={enrollment}
      />
    </div>
  )
}

const EMPTY: TransferForm = {
  sectionId: "",
  effectiveDate: "",
  rollNo: "",
  reason: "",
  overrideCapacity: false,
}

function TransferSheet({
  open,
  onOpenChange,
  enrollment,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  enrollment: StudentEnrollment
}) {
  const t = useTranslations("students.profile")
  const queryClient = useQueryClient()
  const canOverride = can(usePermissions(), "enrollments:override_capacity")
  const sections = useSectionFindAll(
    {
      academicYearId: enrollment.academicYearId,
      classId: enrollment.classId,
      limit: 100,
    },
    { query: { enabled: open } }
  )
  const others = (sections.data?.items ?? []).filter(
    (s) => s.id !== enrollment.sectionId && s.isActive
  )
  const label = (s: Section) =>
    s.shift
      ? t("sectionWithShift", { section: s.name, shift: s.shift.name })
      : s.name

  const sheet = useMutationForm({
    schema: transferSchema,
    defaultValues: EMPTY,
    submit: (form) =>
      enrollmentTransfer(enrollment.id, {
        sectionId: form.sectionId,
        effectiveDate: form.effectiveDate || undefined,
        rollNo: form.rollNo || undefined,
        reason: form.reason || undefined,
        ...(form.overrideCapacity && { overrideCapacity: true }),
      }),
    messages: {
      SECTION_FULL: canOverride ? t("sectionFullOverride") : t("sectionFull"),
      CAPACITY_OVERRIDE_FORBIDDEN: t("sectionFull"),
      ROLL_TAKEN: t("rollTaken"),
      SAME_SECTION: t("sameSection"),
      ENROLLMENT_NOT_ACTIVE: t("notActiveForTransfer"),
    },
    onSuccess: async (moved) => {
      await invalidateApi(
        queryClient,
        "/api/students",
        `/api/enrollments/${enrollment.id}`
      )
      toast.add({
        title: t("moved", { section: moved.section?.name ?? "" }),
        type: "success",
        timeout: 4000,
      })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { register, control } = sheet.form

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("moveSection")}
      description={t("moveDescription", {
        className: enrollment.schoolClass?.name ?? "",
      })}
      form={sheet}
      submitLabel={t("move")}
    >
      <FormField
        id="transfer-section"
        label={t("newSection")}
        error={sheet.errorOf("sectionId")}
      >
        <FormSelect
          id="transfer-section"
          control={control}
          name="sectionId"
          {...ariaFor("transfer-section", sheet.errorOf("sectionId"))}
        >
          <NativeSelectOption value="">{t("chooseSection")}</NativeSelectOption>
          {others.map((s) => (
            <NativeSelectOption key={s.id} value={s.id}>
              {label(s)}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      {sections.isSuccess && others.length === 0 && (
        <p className="-mt-2 text-sm text-muted-foreground">
          {t("noOtherSections")}
        </p>
      )}
      <div className="grid grid-cols-2 gap-4">
        <FormField
          id="transfer-date"
          label={t("fromDateOptional")}
          error={sheet.errorOf("effectiveDate")}
        >
          <Input
            id="transfer-date"
            type="date"
            {...register("effectiveDate")}
          />
        </FormField>
        <FormField
          id="transfer-roll"
          label={t("newRollOptional")}
          error={sheet.errorOf("rollNo")}
        >
          <Input
            id="transfer-roll"
            autoComplete="off"
            {...register("rollNo")}
            {...ariaFor("transfer-roll", sheet.errorOf("rollNo"))}
          />
        </FormField>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">{t("rollHint")}</p>
      <FormField
        id="transfer-reason"
        label={t("reasonOptional")}
        error={sheet.errorOf("reason")}
      >
        <Textarea id="transfer-reason" rows={2} {...register("reason")} />
      </FormField>
      {canOverride && (
        <Controller
          control={control}
          name="overrideCapacity"
          render={({ field }) => (
            <Label className="flex items-start gap-2 text-sm font-normal">
              <Checkbox
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                className="mt-0.5"
              />
              <span>{t("overrideCapacity")}</span>
            </Label>
          )}
        />
      )}
    </FormSheet>
  )
}
