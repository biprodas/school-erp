"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CheckIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useEffect, useState, type FormEvent } from "react"
import { Controller, useFieldArray, type Path } from "react-hook-form"

import type { AdmitStudentDto } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  admissionAdmit,
  useAdmissionOptions,
} from "~/api/generated/tenant-admissions"
import { guardianFindAll } from "~/api/generated/tenant-guardians"
import { FormField, ariaFor } from "~/components/forms/form-field"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { useUnsavedChanges } from "~/components/forms/unsaved-changes"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { invalidateApi } from "~/lib/api/invalidate"
import { newIdempotencyKey } from "~/lib/idempotency-key"
import { cn } from "~/lib/utils"

import {
  ADMISSION_TYPES,
  admitSchema,
  BLOOD_GROUPS,
  emptyGuardian,
  GENDERS,
  RELATIONS,
  type AdmitForm as AdmitFormValues,
} from "../schemas"

const STEPS = ["student", "class", "guardians", "details"] as const
type Step = (typeof STEPS)[number]

/** The fields each step checks before moving on. */
const STEP_FIELDS: Record<Step, Path<AdmitFormValues>[]> = {
  student: ["student"],
  class: ["enrollment"],
  guardians: ["guardians"],
  details: ["details"],
}

const EMPTY: AdmitFormValues = {
  student: {
    firstName: "",
    lastName: "",
    nameBn: "",
    gender: "",
    dob: "",
    admissionNumber: "",
    phone: "",
  },
  enrollment: { academicYearId: "", classId: "", sectionId: "", rollNo: "" },
  guardians: [emptyGuardian("father")],
  primary: 0,
  details: {
    admissionDate: "",
    admissionType: "",
    religion: "",
    bloodGroup: "",
    birthRegNo: "",
    previousSchool: "",
    email: "",
    address: "",
  },
}

const blank = (value: string) => value || undefined

/** The admission request from the form's values. */
function toRequest(
  values: AdmitFormValues,
  allowManualId: boolean
): AdmitStudentDto {
  const { student, enrollment, details } = values
  return {
    student: {
      firstName: student.firstName,
      lastName: student.lastName,
      nameBn: blank(student.nameBn),
      gender: blank(student.gender) as AdmitStudentDto["student"]["gender"],
      dob: blank(student.dob),
      phone: blank(student.phone),
      admissionNumber: allowManualId
        ? blank(student.admissionNumber)
        : undefined,
      admissionDate: blank(details.admissionDate),
      admissionType: blank(
        details.admissionType
      ) as AdmitStudentDto["student"]["admissionType"],
      religion: blank(details.religion),
      bloodGroup: blank(
        details.bloodGroup
      ) as AdmitStudentDto["student"]["bloodGroup"],
      birthRegNo: blank(details.birthRegNo),
      previousSchool: blank(details.previousSchool),
      email: blank(details.email),
      address: blank(details.address),
    },
    enrollment: {
      academicYearId: enrollment.academicYearId,
      classId: enrollment.classId,
      sectionId: enrollment.sectionId,
      rollNo: blank(enrollment.rollNo),
    },
    guardians: values.guardians.map((g, index) => ({
      relation: g.relation,
      isPrimary: index === values.primary,
      ...(g.guardianId
        ? { guardianId: g.guardianId }
        : { createGuardian: { name: g.name, phone: blank(g.phone) } }),
    })),
  }
}

/**
 * `/app/students/new`: admits a student in four steps (PRD 6.6): who they
 * are, their class and section, their guardians (a phone already on file
 * links that guardian, as for a sibling), and optional details. One
 * request makes all of it, so a refused enrollment leaves nothing behind;
 * the Idempotency-Key makes a double submit admit once.
 */
export function AdmitForm() {
  // react-hook-form's `watch` and errors are read live, not memoized.
  "use no memo"
  const t = useTranslations("students.admit")
  const tr = useTranslations("students.relations")
  const tg = useTranslations("students.genders")
  const router = useRouter()
  const queryClient = useQueryClient()
  const options = useAdmissionOptions()
  const allowManualId = options.data?.allowManualStudentId ?? false
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [step, setStep] = useState<Step>("student")

  const sheet = useMutationForm({
    schema: admitSchema,
    defaultValues: EMPTY,
    submit: (values) =>
      admissionAdmit(toRequest(values, allowManualId), {
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    messages: {
      ROLL_TAKEN: t("errors.rollTaken"),
      SECTION_FULL: t("errors.sectionFull"),
      SECTION_NOT_IN_CLASS: t("errors.sectionNotInClass"),
      STUDENT_ID_TAKEN: t("errors.idTaken"),
      MANUAL_ID_NOT_ALLOWED: t("errors.idTaken"),
      CLASS_CODE_REQUIRED: t("errors.numbering"),
      STUDENT_ID_EXHAUSTED: t("errors.numbering"),
      INVALID_PHONE: t("errors.phone"),
      GUARDIAN_REPEATED: t("errors.guardianRepeated"),
      PLAN_LIMIT_REACHED: t("errors.planLimit"),
    },
    onSuccess: async (admitted) => {
      await invalidateApi(queryClient, "/api/students", "/api/guardians")
      toast.add({
        title: t("admitted", { id: admitted.admissionNumber }),
        type: "success",
        timeout: 6000,
      })
      router.push(`/app/students/${admitted.studentId}`)
    },
  })
  useUnsavedChanges(sheet.isDirty)

  const { form } = sheet
  const { register, control, watch, setValue } = form
  const guardians = useFieldArray({ control, name: "guardians" })
  const yearId = watch("enrollment.academicYearId") || null
  const classId = watch("enrollment.classId") || null
  const primary = watch("primary")
  // The current session, once known, unless one was chosen.
  const currentId = current.data?.id
  useEffect(() => {
    if (currentId && !form.getValues("enrollment.academicYearId")) {
      form.setValue("enrollment.academicYearId", currentId)
    }
  }, [currentId, form])

  const index = STEPS.indexOf(step)
  async function next() {
    if (await form.trigger(STEP_FIELDS[step])) setStep(STEPS[index + 1])
  }

  /** The first step holding an error (after a refused submit). */
  const firstStepWithError = () =>
    STEPS.find((s) =>
      STEP_FIELDS[s].some((name) => form.getFieldState(name).invalid)
    )

  // A server error on an earlier step's field: show that step (adjusted
  // while rendering, when a new error arrives).
  const [seenError, setSeenError] = useState<string | null>(null)
  if (sheet.rootError !== seenError) {
    setSeenError(sheet.rootError)
    const failed = sheet.rootError ? firstStepWithError() : undefined
    if (failed && failed !== step) setStep(failed)
  }

  /**
   * Enter in a field moves to the next step; only the last step admits,
   * and then only once every step is valid.
   */
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step !== "details") return void next()
    if (!(await form.trigger())) {
      setStep(firstStepWithError() ?? step)
      return
    }
    sheet.onSubmit(event)
  }

  /** A phone already on file links that guardian instead of a new one. */
  async function lookUp(row: number) {
    const phone = form.getValues(`guardians.${row}.phone`).trim()
    if (phone.replace(/\D/g, "").length < 10) return
    try {
      const found = await guardianFindAll({ phone, limit: 1 })
      const guardian = found.items[0]
      if (guardian) {
        setValue(`guardians.${row}.guardianId`, guardian.id, {
          shouldDirty: true,
        })
        setValue(`guardians.${row}.name`, guardian.name, { shouldDirty: true })
      }
    } catch {
      // No match shown; the server links by phone anyway.
    }
  }

  const field = (name: Path<AdmitFormValues>, id: string) => ({
    ...register(name),
    ...ariaFor(id, sheet.errorOf(name)),
  })
  const input = (
    name: Path<AdmitFormValues>,
    label: string,
    props: React.ComponentProps<typeof Input> = {}
  ) => {
    const id = `admit-${name.replaceAll(".", "-")}`
    return (
      <FormField id={id} label={label} error={sheet.errorOf(name)}>
        <Input id={id} autoComplete="off" {...props} {...field(name, id)} />
      </FormField>
    )
  }

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="flex flex-col gap-6"
    >
      <ol aria-label={t("steps")} className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              aria-current={s === step ? "step" : undefined}
              disabled={i > index}
              onClick={() => setStep(s)}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
                s === step && "border-primary bg-primary/10 font-medium",
                i > index && "text-muted-foreground"
              )}
            >
              <span
                aria-hidden
                className="flex size-5 items-center justify-center rounded-full bg-muted text-xs"
              >
                {i < index ? <CheckIcon className="size-3" /> : i + 1}
              </span>
              {t(`stepNames.${s}`)}
            </button>
          </li>
        ))}
      </ol>

      <section
        aria-labelledby="admit-step-heading"
        className="flex flex-col gap-4 rounded-xl border p-4"
      >
        <h2 id="admit-step-heading" className="font-medium">
          {t(`stepTitles.${step}`)}
        </h2>

        {step === "student" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("student.firstName", t("firstName"))}
              {input("student.lastName", t("lastName"))}
            </div>
            {input("student.nameBn", t("nameBnOptional"), { lang: "bn" })}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="admit-gender" label={t("genderOptional")}>
                <NativeSelect id="admit-gender" {...register("student.gender")}>
                  <NativeSelectOption value="">
                    {t("notSet")}
                  </NativeSelectOption>
                  {GENDERS.map((g) => (
                    <NativeSelectOption key={g} value={g}>
                      {tg(g)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
              {input("student.dob", t("dobOptional"), { type: "date" })}
            </div>
            {input("student.phone", t("phoneOptional"), {
              type: "tel",
              inputMode: "tel",
            })}
            {allowManualId ? (
              <>
                {input("student.admissionNumber", t("idOptional"))}
                <p className="-mt-2 text-sm text-muted-foreground">
                  {t("idHint")}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("idGenerated")}
              </p>
            )}
          </>
        )}

        {step === "class" && (
          <>
            <Controller
              control={control}
              name="enrollment.academicYearId"
              render={({ field: session }) => (
                <SessionPicker
                  label={t("session")}
                  value={session.value || null}
                  onChange={(id) => {
                    session.onChange(id ?? "")
                    setValue("enrollment.sectionId", "")
                  }}
                  error={sheet.errorOf("enrollment.academicYearId")}
                />
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="enrollment.classId"
                render={({ field: cls }) => (
                  <ClassPicker
                    label={t("class")}
                    value={cls.value || null}
                    onChange={(id) => {
                      cls.onChange(id ?? "")
                      setValue("enrollment.sectionId", "")
                    }}
                    error={sheet.errorOf("enrollment.classId")}
                  />
                )}
              />
              <Controller
                control={control}
                name="enrollment.sectionId"
                render={({ field: section }) => (
                  <SectionPicker
                    label={t("section")}
                    academicYearId={yearId}
                    classId={classId}
                    value={section.value || null}
                    onChange={(id) => section.onChange(id ?? "")}
                    error={sheet.errorOf("enrollment.sectionId")}
                  />
                )}
              />
            </div>
            {input("enrollment.rollNo", t("rollOptional"))}
          </>
        )}

        {step === "guardians" && (
          <>
            <p className="text-sm text-muted-foreground">
              {t("guardiansHint")}
            </p>
            <ul className="flex flex-col gap-4">
              {guardians.fields.map((row, i) => {
                const linked = watch(`guardians.${i}.guardianId`)
                const prefix = `admit-guardians-${i}`
                return (
                  <li
                    key={row.id}
                    className="flex flex-col gap-3 rounded-lg border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {t("guardianN", { n: i + 1 })}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("removeGuardian", { n: i + 1 })}
                        onClick={() => {
                          guardians.remove(i)
                          if (primary >= i && primary > 0) {
                            setValue("primary", primary - 1)
                          }
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField
                        id={`${prefix}-relation`}
                        label={t("relation")}
                      >
                        <NativeSelect
                          id={`${prefix}-relation`}
                          {...register(`guardians.${i}.relation`)}
                        >
                          {RELATIONS.map((r) => (
                            <NativeSelectOption key={r} value={r}>
                              {tr(r)}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </FormField>
                      <FormField
                        id={`${prefix}-phone`}
                        label={t("phoneOptional")}
                        error={sheet.errorOf(`guardians.${i}.phone`)}
                      >
                        <Input
                          id={`${prefix}-phone`}
                          type="tel"
                          inputMode="tel"
                          autoComplete="off"
                          {...register(`guardians.${i}.phone`, {
                            onChange: () => {
                              // A new number: no longer the guardian found.
                              if (form.getValues(`guardians.${i}.guardianId`)) {
                                setValue(`guardians.${i}.guardianId`, "")
                                setValue(`guardians.${i}.name`, "")
                              }
                            },
                            onBlur: () => void lookUp(i),
                          })}
                        />
                      </FormField>
                    </div>
                    {linked ? (
                      <p
                        role="status"
                        className="rounded-md bg-muted px-3 py-2 text-sm"
                      >
                        {t("existingGuardian", {
                          name: watch(`guardians.${i}.name`),
                        })}
                      </p>
                    ) : (
                      input(`guardians.${i}.name`, t("guardianName"))
                    )}
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="admit-primary"
                        checked={primary === i}
                        onChange={() =>
                          setValue("primary", i, { shouldDirty: true })
                        }
                      />
                      {t("primaryContact")}
                    </label>
                  </li>
                )
              })}
            </ul>
            {guardians.fields.length < 4 && (
              <Button
                type="button"
                variant="outline"
                className="self-start"
                onClick={() =>
                  guardians.append(
                    emptyGuardian(
                      guardians.fields.length === 1
                        ? "mother"
                        : "local_guardian"
                    )
                  )
                }
              >
                <PlusIcon data-icon="inline-start" />
                {t("addGuardian")}
              </Button>
            )}
          </>
        )}

        {step === "details" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("details.admissionDate", t("admissionDateOptional"), {
                type: "date",
              })}
              <FormField id="admit-type" label={t("admissionTypeOptional")}>
                <NativeSelect
                  id="admit-type"
                  {...register("details.admissionType")}
                >
                  <NativeSelectOption value="">
                    {t("notSet")}
                  </NativeSelectOption>
                  {ADMISSION_TYPES.map((type) => (
                    <NativeSelectOption key={type} value={type}>
                      {t(`admissionTypes.${type}`)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("details.religion", t("religionOptional"))}
              <FormField id="admit-blood" label={t("bloodGroupOptional")}>
                <NativeSelect
                  id="admit-blood"
                  {...register("details.bloodGroup")}
                >
                  <NativeSelectOption value="">
                    {t("notSet")}
                  </NativeSelectOption>
                  {BLOOD_GROUPS.map((group) => (
                    <NativeSelectOption key={group} value={group}>
                      {group}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {input("details.birthRegNo", t("birthRegOptional"), {
                inputMode: "numeric",
              })}
              {input("details.email", t("emailOptional"), { type: "email" })}
            </div>
            {input("details.previousSchool", t("previousSchoolOptional"))}
            <FormField id="admit-address" label={t("addressOptional")}>
              <Textarea
                id="admit-address"
                rows={2}
                {...register("details.address")}
              />
            </FormField>
          </>
        )}
      </section>

      {sheet.rootError && (
        <p role="alert" className="text-sm text-destructive">
          {sheet.rootError}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={index === 0}
          onClick={() => setStep(STEPS[index - 1])}
        >
          {t("back")}
        </Button>
        {step === "details" ? (
          <Button
            type="submit"
            disabled={sheet.pending}
            aria-busy={sheet.pending}
          >
            {t("submit")}
          </Button>
        ) : (
          // A submit button, so Enter in a field moves on (onSubmit goes
          // to the next step until the last one).
          <Button type="submit">{t("next")}</Button>
        )}
      </div>
    </form>
  )
}
