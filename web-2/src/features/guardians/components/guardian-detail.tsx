"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import {
  guardianPortalSlip,
  guardianRemove,
  useGuardianFindOne,
  useGuardianStudents,
} from "~/api/generated/tenant-guardians"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRecordCrumb } from "~/features/shell/record-crumb"
import { PortalSlipButton } from "~/features/students/components/portal-slip"
import {
  DetailList,
  Panel,
  TabState,
} from "~/features/students/components/profile/profile-bits"
import { StudentStatusBadge } from "~/features/students/components/student-bits"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { GuardianSheet } from "./guardian-sheet"

/**
 * `/app/guardians/<id>`: a guardian's details (NID only for staff who may
 * read it), their portal sign-in and the children linked to them that the
 * caller reaches, each linking to the student's profile.
 */
export function GuardianDetail({ id }: { id: string }) {
  const t = useTranslations("guardians.detail")
  const tr = useTranslations("students.relations")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const router = useRouter()
  const queryClient = useQueryClient()

  const query = useGuardianFindOne(id, { query: { retry: false } })
  const children = useGuardianStudents(id, {
    query: { enabled: query.isSuccess },
  })
  const guardian = query.data
  useRecordCrumb(guardian?.name)

  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const remove = useMutation({
    mutationFn: () => guardianRemove(id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/guardians", "/api/students")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      router.push("/app/guardians")
    },
  })

  if (isApiError(query.error) && query.error.status === 403) {
    return <NoAccess />
  }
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
          href="/app/guardians"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToGuardians")}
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
  if (!guardian) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-20" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  const kids = children.data ?? []
  const details: [string, React.ReactNode][] = [
    [t("phone"), guardian.phone],
    [t("email"), guardian.email],
    [t("occupation"), guardian.occupation],
    [t("income"), guardian.income === null ? null : f.money(guardian.income)],
    [t("address"), guardian.address],
  ]
  if (guardian.nid !== undefined) details.push([t("nid"), guardian.nid])

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-2xl font-semibold">{guardian.name}</h1>
          {guardian.nameBn && (
            <p lang="bn" className="text-muted-foreground">
              {guardian.nameBn}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {guardian.userId ? t("portalYes") : t("portalNo")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(permissions, "guardians:update") && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          )}
          {can(permissions, "guardians:update") && guardian.userId && (
            <PortalSlipButton
              name={guardian.name}
              issue={() => guardianPortalSlip(id)}
            />
          )}
          {can(permissions, "guardians:delete") && (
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

      <Panel id="guardian-details" title={t("details")}>
        <DetailList items={details} />
      </Panel>

      <Panel id="guardian-children" title={t("children")}>
        <TabState query={children} empty={kids.length === 0}>
          {t("noChildren")}
        </TabState>
        {kids.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {kids.map((child) => (
              <li
                key={child.linkId}
                className="flex flex-col gap-1 rounded-lg border p-3"
              >
                <Link
                  href={`/app/students/${child.student.id}`}
                  className="font-medium hover:underline"
                >
                  {child.student.fullName}
                </Link>
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span>{tr(child.relation)}</span>
                  {child.isPrimary && <Badge>{t("primary")}</Badge>}
                  {child.isEmergency && (
                    <Badge variant="secondary">{t("emergency")}</Badge>
                  )}
                  <StudentStatusBadge status={child.student.status} />
                </p>
                <p className="text-sm">
                  {t("studentId", { id: child.student.admissionNumber })}
                  {child.student.placement &&
                    ` · ${t("placement", {
                      className: child.student.placement.className,
                      section: child.student.placement.sectionName,
                    })}`}
                  {child.student.placement?.rollNo &&
                    ` · ${t("roll", { roll: child.student.placement.rollNo })}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <GuardianSheet
        open={editing}
        onOpenChange={setEditing}
        guardian={guardian}
        mayWriteNid={can(permissions, "guardians:read_sensitive")}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle", { name: guardian.name })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => remove.mutate()}
      />
    </div>
  )
}
