"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import type { StudentOverviewDto } from "~/api/generated/model"
import { studentUploadPhoto } from "~/api/generated/tenant-students"
import { FileDrop } from "~/components/file-drop"
import { Badge } from "~/components/ui/badge"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { DetailList, Panel } from "./profile-bits"

/** The profile's first tab: details, placement, attendance and results. */
export function OverviewTab({ overview }: { overview: StudentOverviewDto }) {
  const t = useTranslations("students.profile")
  const ts = useTranslations("students")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const queryClient = useQueryClient()
  const student = overview.profile
  const current = overview.currentEnrollment

  const photo = useMutation({
    mutationFn: (file: File) => studentUploadPhoto(student.id, { file }),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/students")
      toast.add({ title: t("photoSaved"), type: "success", timeout: 4000 })
    },
  })

  const details: [string, ReactNode][] = [
    [t("dob"), student.dob && f.date(student.dob)],
    [t("gender"), student.gender && ts(`genders.${student.gender}`)],
    [t("bloodGroup"), student.bloodGroup],
    [t("religion"), student.religion],
    [t("nationality"), student.nationality],
    [t("birthRegNo"), student.birthRegNo],
    [t("phone"), student.phone],
    [t("email"), student.email],
    [
      t("admissionDate"),
      student.admissionDate && f.date(student.admissionDate),
    ],
    [
      t("admissionType"),
      student.admissionType &&
        ts(`admit.admissionTypes.${student.admissionType}`),
    ],
    [t("previousSchool"), student.previousSchool],
    [t("address"), student.address],
  ]

  const attendance = overview.attendance

  return (
    <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-6">
        <Panel id="details-heading" title={t("details")}>
          <DetailList items={details} />
        </Panel>

        {overview.results && (
          <Panel id="results-heading" title={t("results")}>
            {overview.results.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noResults")}</p>
            ) : (
              <ul className="divide-y">
                {overview.results.map((result) => (
                  <li
                    key={result.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <span className="font-medium">{result.name}</span>
                    <span className="flex items-center gap-2 text-sm">
                      {result.gpa !== null && (
                        <span>{t("gpa", { gpa: f.number(result.gpa) })}</span>
                      )}
                      <Badge
                        variant={result.passed ? "default" : "destructive"}
                      >
                        {result.grade}
                      </Badge>
                      {result.positionSection !== null && (
                        <span className="text-muted-foreground">
                          {t("position", {
                            position: f.number(result.positionSection),
                          })}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>

      <div className="flex flex-col gap-6">
        <Panel id="placement-heading" title={t("currentClass")}>
          {current ? (
            <DetailList
              items={[
                [t("session"), current.academicYear?.name],
                [t("class"), current.schoolClass?.name],
                [t("section"), current.section?.name],
                [t("rollLabel"), current.rollNo],
                ...(current.subjectGroup
                  ? ([[t("group"), current.subjectGroup.name]] as [
                      string,
                      ReactNode,
                    ][])
                  : []),
              ]}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t("notEnrolled")}</p>
          )}
        </Panel>

        {attendance && (
          <Panel id="attendance-heading" title={t("attendance")}>
            {attendance.days === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("noAttendance")}
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                <p className="text-3xl font-semibold">
                  {attendance.percentage === null
                    ? "—"
                    : f.percent(attendance.percentage)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("attendanceRange", {
                    from: f.date(attendance.from),
                    to: f.date(attendance.to),
                  })}
                </p>
                <DetailList
                  items={[
                    [t("daysPresent"), f.number(attendance.present)],
                    [t("daysAbsent"), f.number(attendance.absent)],
                    [t("daysLate"), f.number(attendance.late)],
                    [t("daysLeave"), f.number(attendance.leave)],
                  ]}
                />
              </div>
            )}
          </Panel>
        )}

        {can(permissions, "students:update") && (
          <Panel id="photo-heading" title={t("photo")}>
            <FileDrop
              purpose="student_photo"
              label={student.photoUrl ? t("replacePhoto") : t("addPhoto")}
              onFile={(file) => photo.mutate(file)}
              uploading={photo.isPending}
              error={photo.error ? ta(apiErrorMessage(photo.error)) : null}
            />
          </Panel>
        )}
      </div>
    </div>
  )
}
