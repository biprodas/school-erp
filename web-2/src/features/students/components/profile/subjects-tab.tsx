"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller, useWatch } from "react-hook-form"

import type {
  ClassSubject,
  StudentEnrollment,
  StudentSubject,
} from "~/api/generated/model"
import { useClassSubjectGroupFindAll } from "~/api/generated/tenant-class-subject-groups"
import { useClassSubjectFindAll } from "~/api/generated/tenant-class-subjects"
import {
  enrollmentUpdate,
  studentSubjectDeselect,
  studentSubjectSelect,
  useStudentSubjectList,
} from "~/api/generated/tenant-enrollments"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import {
  subjectChoiceSchema,
  type SubjectChoiceForm,
} from "../../profile-schemas"
import { Panel, TabState } from "./profile-bits"

/** Types a student may take as their 4th subject (the API's rule). */
const FOURTH_TYPES = ["fourth", "optional"]

/**
 * What the student studies in their current class: the compulsory
 * subjects everyone in their group takes, and the optional, elective and
 * 4th subjects they chose. Who sits which exam follows from this (only
 * students taking a subject get marks for it).
 */
export function SubjectsTab({
  studentId,
  enrollment,
}: {
  studentId: string
  enrollment: StudentEnrollment
}) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const place = {
    classId: enrollment.classId,
    academicYearId: enrollment.academicYearId,
    limit: 100,
  }
  const classSubjects = useClassSubjectFindAll(place)
  const groups = useClassSubjectGroupFindAll(place)
  const choices = useStudentSubjectList(enrollment.id)

  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<StudentSubject | null>(null)

  const refresh = () =>
    invalidateApi(
      queryClient,
      `/api/enrollments/${enrollment.id}`,
      `/api/students/${studentId}`
    )

  const remove = useMutation({
    mutationFn: (linkId: string) =>
      studentSubjectDeselect(enrollment.id, linkId),
    onSuccess: async () => {
      await refresh()
      setRemoving(null)
      toast.add({ title: t("subjectRemoved"), type: "success", timeout: 4000 })
    },
  })
  const setGroup = useMutation({
    mutationFn: (subjectGroupId: string) =>
      enrollmentUpdate(enrollment.id, {
        subjectGroupId: subjectGroupId || null,
      }),
    onSuccess: async () => {
      await refresh()
      toast.add({ title: t("groupSaved"), type: "success", timeout: 4000 })
    },
  })

  const offered = classSubjects.data?.items ?? []
  const chosen = choices.data ?? []
  const inGroup = (cs: ClassSubject) =>
    !cs.subjectGroupId || cs.subjectGroupId === enrollment.subjectGroupId
  const compulsory = offered.filter(
    (cs) => cs.subjectType === "compulsory" && inGroup(cs)
  )
  const offeredFor = (subjectId: string) =>
    offered.find((cs) => cs.subjectId === subjectId)
  const choosable = offered.filter(
    (cs) =>
      cs.subjectType !== "compulsory" &&
      inGroup(cs) &&
      !chosen.some((c) => c.subjectId === cs.subjectId)
  )
  const hasFourth = chosen.some((c) => c.isFourthSubject)
  const classGroups = groups.data?.items ?? []

  return (
    <div className="flex flex-col gap-6">
      {classGroups.length > 0 && (
        <Panel id="group-heading" title={t("group")}>
          <div className="flex flex-col gap-2">
            {can(permissions, "enrollments:update") ? (
              <div className="flex max-w-sm flex-col gap-1.5">
                <Label htmlFor="enrollment-group">{t("groupLabel")}</Label>
                <NativeSelect
                  id="enrollment-group"
                  value={enrollment.subjectGroupId ?? ""}
                  disabled={setGroup.isPending}
                  onChange={(event) => setGroup.mutate(event.target.value)}
                >
                  <NativeSelectOption value="">
                    {t("noGroup")}
                  </NativeSelectOption>
                  {classGroups.map((g) => (
                    <NativeSelectOption key={g.id} value={g.subjectGroupId}>
                      {g.subjectGroup.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            ) : (
              <p>{enrollment.subjectGroup?.name ?? t("noGroup")}</p>
            )}
            <p className="text-sm text-muted-foreground">{t("groupHint")}</p>
            {setGroup.error && (
              <p role="alert" className="text-sm text-destructive">
                {ta(apiErrorMessage(setGroup.error))}
              </p>
            )}
          </div>
        </Panel>
      )}

      <Panel id="compulsory-heading" title={t("compulsorySubjects")}>
        <TabState query={classSubjects} empty={compulsory.length === 0}>
          {t("noCompulsory")}
        </TabState>
        {compulsory.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {compulsory.map((cs) => (
              <li key={cs.id}>
                <Badge variant="secondary">{cs.subject.name}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        id="chosen-heading"
        title={t("chosenSubjects")}
        actions={
          can(permissions, "student_subjects:create") &&
          choosable.length > 0 && (
            <Button size="sm" onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden />
              {t("addSubject")}
            </Button>
          )
        }
      >
        <TabState query={choices} empty={chosen.length === 0}>
          {t("noChosen")}
        </TabState>
        {chosen.length > 0 && (
          <ul className="divide-y">
            {chosen.map((choice) => {
              const cs = offeredFor(choice.subjectId)
              const counts = !!cs && inGroup(cs)
              return (
                <li
                  key={choice.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex flex-col gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{choice.subject.name}</span>
                      {cs && (
                        <span className="text-sm text-muted-foreground">
                          {t(`subjectTypes.${cs.subjectType}`)}
                        </span>
                      )}
                      {choice.isFourthSubject && (
                        <Badge>{t("fourthSubject")}</Badge>
                      )}
                    </p>
                    {!counts && (
                      <p className="text-sm text-destructive">
                        {t("choiceNotCounted")}
                      </p>
                    )}
                  </div>
                  {can(permissions, "student_subjects:delete") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => {
                        remove.reset()
                        setRemoving(choice)
                      }}
                    >
                      {t("remove")}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <ChoiceSheet
        open={adding}
        onOpenChange={setAdding}
        enrollmentId={enrollment.id}
        choosable={choosable}
        hasFourth={hasFourth}
        onSaved={refresh}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("removeSubjectTitle", {
          subject: removing?.subject.name ?? "",
        })}
        description={t("removeSubjectDescription")}
        confirmLabel={t("remove")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => {
          if (removing) remove.mutate(removing.id)
        }}
      />
    </div>
  )
}

const EMPTY: SubjectChoiceForm = { subjectId: "", isFourthSubject: false }

/** Adds one of the subjects the class offers to choose. */
function ChoiceSheet({
  open,
  onOpenChange,
  enrollmentId,
  choosable,
  hasFourth,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  enrollmentId: string
  choosable: ClassSubject[]
  /** The student already has a 4th subject (only one is allowed). */
  hasFourth: boolean
  onSaved: () => Promise<void>
}) {
  const t = useTranslations("students.profile")

  const sheet = useMutationForm({
    schema: subjectChoiceSchema,
    defaultValues: EMPTY,
    submit: (form) =>
      studentSubjectSelect(enrollmentId, {
        subjectId: form.subjectId,
        ...(form.isFourthSubject && { isFourthSubject: true }),
      }),
    messages: {
      FOURTH_SUBJECT_TAKEN: t("fourthTaken"),
      NOT_A_FOURTH_SUBJECT: t("notFourthType"),
    },
    onSuccess: async () => {
      await onSaved()
      toast.add({ title: t("subjectAdded"), type: "success", timeout: 4000 })
      onOpenChange(false)
    },
  })

  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { control, setValue } = sheet.form
  const subjectId = useWatch({ control, name: "subjectId" })
  const picked = choosable.find((cs) => cs.subjectId === subjectId)
  const fourthAllowed =
    !hasFourth && !!picked && FOURTH_TYPES.includes(picked.subjectType)
  // A subject that can't be the 4th one clears the box.
  useEffect(() => {
    if (!fourthAllowed) setValue("isFourthSubject", false)
  }, [fourthAllowed, setValue])

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("addSubject")}
      form={sheet}
      submitLabel={t("add")}
    >
      <FormField
        id="choice-subject"
        label={t("subject")}
        error={sheet.errorOf("subjectId")}
      >
        <FormSelect id="choice-subject" control={control} name="subjectId">
          <NativeSelectOption value="">{t("chooseSubject")}</NativeSelectOption>
          {choosable.map((cs) => (
            <NativeSelectOption key={cs.id} value={cs.subjectId}>
              {t("subjectOption", {
                subject: cs.subject.name,
                type: t(`subjectTypes.${cs.subjectType}`),
              })}
            </NativeSelectOption>
          ))}
        </FormSelect>
      </FormField>
      <Controller
        control={control}
        name="isFourthSubject"
        render={({ field }) => (
          <Label className="flex items-start gap-2 text-sm font-normal">
            <Checkbox
              checked={field.value}
              disabled={!fourthAllowed}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              className="mt-0.5"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("asFourth")}</span>
              <span className="text-xs text-muted-foreground">
                {hasFourth ? t("fourthTaken") : t("asFourthHint")}
              </span>
            </span>
          </Label>
        )}
      />
    </FormSheet>
  )
}
