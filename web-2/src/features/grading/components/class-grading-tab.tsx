"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"

import type { Class, ClassGrading, GradingSystem } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  classGradingRemove,
  classGradingSet,
  useClassGradingFindAll,
  useGradingSystemFindAll,
} from "~/api/generated/tenant-grading"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { SessionPicker } from "~/features/pickers/pickers"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

/**
 * Which grading system each class uses in a session: the school's default
 * unless it is given its own. Each choice is saved as it is made.
 */
export function ClassGradingTab() {
  const t = useTranslations("grading.classes")
  const ta = useTranslations("apiErrors")
  const [sessionParam, setSession] = useQueryState("session", parseAsString)
  const current = useAcademicYearFindCurrent({
    query: { retry: false, enabled: !sessionParam },
  })
  const yearId = sessionParam ?? current.data?.id ?? null
  const noCurrent =
    !sessionParam &&
    isApiError(current.error) &&
    current.error.code === "NO_CURRENT_SESSION"

  const classes = useClassFindAll({ limit: 100 })
  const systems = useGradingSystemFindAll()
  const assigned = useClassGradingFindAll(
    { academicYearId: yearId ?? undefined },
    { query: { enabled: !!yearId } }
  )
  const error =
    (noCurrent ? null : current.error) ??
    classes.error ??
    systems.error ??
    assigned.error

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">{t("hint")}</p>
        <SessionPicker
          className="w-full sm:w-56"
          label={t("session")}
          value={yearId}
          onChange={(id) => void setSession(id)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(error))}
        </p>
      ) : noCurrent ? (
        <Note>{t("chooseSession")}</Note>
      ) : !yearId || !classes.data || !systems.data || !assigned.data ? (
        <div role="status" aria-label={t("loading")}>
          <Skeleton className="h-40" />
        </div>
      ) : systems.data.length === 0 ? (
        <Note>{t("noSystems")}</Note>
      ) : classes.data.items.length === 0 ? (
        <Note>{t("noClasses")}</Note>
      ) : (
        <ul
          aria-label={t("listLabel")}
          className="flex flex-col divide-y rounded-lg border"
        >
          {classes.data.items.map((schoolClass) => (
            <ClassRow
              key={`${yearId}:${schoolClass.id}`}
              yearId={yearId}
              schoolClass={schoolClass}
              systems={systems.data}
              own={assigned.data.find((g) => g.classId === schoolClass.id)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

const Note = ({ children }: { children: string }) => (
  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
    {children}
  </p>
)

function ClassRow({
  yearId,
  schoolClass,
  systems,
  own,
}: {
  yearId: string
  schoolClass: Class
  systems: GradingSystem[]
  own: ClassGrading | undefined
}) {
  const t = useTranslations("grading.classes")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const mayEdit = allows(permissions, { permission: "grading_systems:update" })
  const standard = systems.find((s) => s.isDefault)
  const id = `class-grading-${schoolClass.id}`

  const save = useMutation({
    /** `""` is the school's default: the class's own choice is dropped. */
    mutationFn: async (systemId: string): Promise<void> => {
      if (systemId) {
        await classGradingSet({
          academicYearId: yearId,
          classId: schoolClass.id,
          gradingSystemId: systemId,
        })
      } else if (own) {
        await classGradingRemove(own.id)
      }
    },
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/class-grading")
      toast.add({
        title: t("saved", { className: schoolClass.name }),
        type: "success",
        timeout: 4000,
      })
    },
    onError: (error) =>
      toast.add({ title: ta(apiErrorMessage(error)), type: "error" }),
  })
  const defaultLabel = standard
    ? t("default", { name: standard.name })
    : t("noDefault")
  // The choice shows at once, and goes back if saving fails.
  const value = save.isPending ? save.variables : (own?.gradingSystemId ?? "")

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      {mayEdit ? (
        <>
          <label htmlFor={id} className="font-medium">
            {schoolClass.name}
          </label>
          <NativeSelect
            id={id}
            className="w-full sm:w-72"
            value={value}
            disabled={save.isPending}
            onChange={(event) => save.mutate(event.target.value)}
          >
            <NativeSelectOption value="">{defaultLabel}</NativeSelectOption>
            {systems.map((system) => (
              <NativeSelectOption key={system.id} value={system.id}>
                {system.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </>
      ) : (
        <>
          <span className="font-medium">{schoolClass.name}</span>
          <span className="text-sm text-muted-foreground">
            {systems.find((s) => s.id === own?.gradingSystemId)?.name ??
              defaultLabel}
          </span>
        </>
      )}
    </li>
  )
}
