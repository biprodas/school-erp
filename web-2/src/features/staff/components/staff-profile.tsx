"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import {
  employeeRemove,
  employeeUploadPhoto,
  useEmployeeFindOne,
} from "~/api/generated/tenant-employees"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { FileDrop } from "~/components/file-drop"
import { NoAccess } from "~/components/no-access"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRecordCrumb } from "~/features/shell/record-crumb"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { EmployeeSheet } from "./employee-sheet"
import { InviteSheet } from "./invite-sheet"
import { EmployeeStatusBadge, StaffAvatar } from "./staff-bits"

/**
 * `/dashboard/staff/<id>`: one staff member's profile with their photo,
 * details and sign-in, and the actions on them: edit, invite to sign in,
 * delete.
 */
export function StaffProfile({ id }: { id: string }) {
  const t = useTranslations("staff.profile")
  const td = useTranslations("staff.directory")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const router = useRouter()
  const queryClient = useQueryClient()

  const query = useEmployeeFindOne(id, { query: { retry: false } })
  const employee = query.data
  useRecordCrumb(employee?.fullName)

  const [editing, setEditing] = useState(false)
  const [inviting, setInviting] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const photo = useMutation({
    mutationFn: (file: File) => employeeUploadPhoto(id, { file }),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/employees")
      toast.add({ title: t("photoSaved"), type: "success", timeout: 4000 })
    },
  })
  const remove = useMutation({
    mutationFn: () => employeeRemove(id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/employees")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      router.push("/dashboard/staff")
    },
  })

  if (isApiError(query.error) && query.error.status === 403) {
    return <NoAccess />
  }
  // 400: not an id at all (a mistyped link); 404: no such staff member.
  if (
    isApiError(query.error) &&
    (query.error.status === 404 || query.error.status === 400)
  ) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("notFoundTitle")}</EmptyTitle>
          <EmptyDescription>{t("notFoundDescription")}</EmptyDescription>
        </EmptyHeader>
        <Link
          href="/dashboard/staff"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToStaff")}
        </Link>
      </Empty>
    )
  }
  if (query.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(query.error))}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }
  if (!employee) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  const canInvite = can("users:create") && !employee.userId
  const role = [employee.designation?.title, employee.department?.name]
    .filter(Boolean)
    .join(" · ")
  const details: [string, ReactNode][] = [
    [td("number"), employee.employeeNumber],
    [td("phone"), employee.phone],
    [td("email"), employee.email],
    [
      td("employmentType"),
      employee.employmentType &&
        td(`employmentTypes.${employee.employmentType}`),
    ],
    [t("joined"), employee.joiningDate && f.date(employee.joiningDate)],
    [t("gender"), employee.gender && td(`genders.${employee.gender}`)],
    [t("dob"), employee.dob && f.date(employee.dob)],
    [t("qualification"), employee.qualification],
    [t("address"), employee.address],
    // Only sent to holders of employees:read_sensitive.
    ...(employee.nid !== undefined
      ? ([[t("nid"), employee.nid]] as [string, ReactNode][])
      : []),
  ]

  const deleteError = remove.error
    ? isApiError(remove.error) &&
      remove.error.code === "EMPLOYEE_HAS_ASSIGNMENTS"
      ? t("hasAssignments")
      : ta(apiErrorMessage(remove.error))
    : null

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center gap-4">
        <StaffAvatar
          employee={employee}
          photoUrl={employee.photoUrl}
          size="lg"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-2xl font-semibold">{employee.fullName}</h1>
          {employee.nameBn && (
            <p lang="bn" className="text-muted-foreground">
              {employee.nameBn}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {role && <span>{role}</span>}
            <EmployeeStatusBadge status={employee.status} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("employees:update") && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          )}
          {canInvite && (
            <Button onClick={() => setInviting(true)}>{t("invite")}</Button>
          )}
          {can("employees:delete") && (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                remove.reset()
                setDeleting(true)
              }}
            >
              {t("delete")}
            </Button>
          )}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
        <section
          aria-labelledby="details-heading"
          className="rounded-xl border p-4"
        >
          <h2 id="details-heading" className="mb-3 font-medium">
            {t("details")}
          </h2>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-0.5">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="break-words">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="flex flex-col gap-6">
          <section
            aria-labelledby="signin-heading"
            className="rounded-xl border p-4"
          >
            <h2 id="signin-heading" className="mb-2 font-medium">
              {t("signIn")}
            </h2>
            <p className="text-sm">
              {employee.userId
                ? t("canSignIn", {
                    account: employee.user?.email ?? employee.user?.phone ?? "",
                  })
                : employee.email || employee.phone
                  ? t("noSignIn")
                  : t("noContact")}
            </p>
          </section>
          {can("employees:update") && (
            <section
              aria-labelledby="photo-heading"
              className="rounded-xl border p-4"
            >
              <h2 id="photo-heading" className="mb-2 font-medium">
                {t("photo")}
              </h2>
              <FileDrop
                purpose="employee_photo"
                label={employee.photoUrl ? t("replacePhoto") : t("addPhoto")}
                onFile={(file) => photo.mutate(file)}
                uploading={photo.isPending}
                error={photo.error ? ta(apiErrorMessage(photo.error)) : null}
              />
            </section>
          )}
        </div>
      </div>

      <EmployeeSheet
        open={editing}
        onOpenChange={setEditing}
        employee={employee}
      />
      {/* Stays mounted after the invite links them: it shows the result. */}
      {can("users:create") && (
        <InviteSheet
          open={inviting}
          onOpenChange={setInviting}
          employee={employee}
        />
      )}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle", { name: employee.fullName })}
        description={
          employee.userId
            ? t("deleteDescriptionSignIn")
            : t("deleteDescription")
        }
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={deleteError}
        onConfirm={() => remove.mutate()}
      />
    </div>
  )
}
