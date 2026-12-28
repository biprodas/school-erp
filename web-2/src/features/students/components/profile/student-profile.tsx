"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { StudentOverviewDto } from "~/api/generated/model"
import {
  studentPortalSlip,
  studentRemove,
  useStudentOverviewGet,
} from "~/api/generated/tenant-students"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { toast } from "~/components/ui/toast"
import { can, type Permissions } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRecordCrumb } from "~/features/shell/record-crumb"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { initials } from "~/lib/initials"

import { PortalSlipButton } from "../portal-slip"
import { StudentStatusBadge } from "../student-bits"
import { AddressesTab } from "./addresses-tab"
import { ContactsTab } from "./contacts-tab"
import { DocumentsTab } from "./documents-tab"
import { GuardiansTab } from "./guardians-tab"
import { HistoryTab } from "./history-tab"
import { MedicalTab } from "./medical-tab"
import { NotesTab } from "./notes-tab"
import { OverviewTab } from "./overview-tab"
import { nextStatuses, StatusSheet } from "./status-sheet"
import { FeesTab } from "./fees-tab"
import { StudentSheet } from "./student-sheet"
import { SubjectsTab } from "./subjects-tab"
import { TransfersTab } from "./transfers-tab"

const TABS = [
  "overview",
  "guardians",
  "subjects",
  "transfers",
  "fees",
  "addresses",
  "contacts",
  "documents",
  "medical",
  "notes",
  "history",
] as const
type Tab = (typeof TABS)[number]

/**
 * The tabs the caller may open: the overview leaves out what they can't
 * read; subjects and transfers need the current enrollment and their key,
 * fees need `fees:read`.
 */
function visibleTabs(
  overview: StudentOverviewDto,
  permissions: Permissions
): Tab[] {
  return TABS.filter((tab) => {
    if (tab === "subjects") {
      return (
        !!overview.currentEnrollment &&
        can(permissions, "student_subjects:read")
      )
    }
    if (tab === "transfers") {
      return (
        !!overview.currentEnrollment && can(permissions, "enrollments:read")
      )
    }
    if (tab === "fees") return can(permissions, "fees:read")
    if (tab === "guardians") return overview.guardians !== null
    if (tab === "documents") return overview.documents !== null
    if (tab === "medical") return overview.medical !== null
    if (tab === "notes") return overview.notes !== null
    return true
  })
}

/**
 * `/app/students/<id>`: one student's profile (PRD 6.6). The header and
 * the overview come from `GET /students/:id/overview`; every other tab
 * loads its own records when opened, so health data and sensitive notes
 * are read (and audited) only when someone looks at them. The open tab is
 * in the URL (`?tab=`).
 */
export function StudentProfile({ id }: { id: string }) {
  const t = useTranslations("students.profile")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const router = useRouter()
  const queryClient = useQueryClient()

  const query = useStudentOverviewGet(id, { query: { retry: false } })
  const overview = query.data
  const student = overview?.profile
  useRecordCrumb(student?.fullName)

  const [tabParam, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("overview")
  )
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [changingStatus, setChangingStatus] = useState(false)

  const remove = useMutation({
    mutationFn: () => studentRemove(id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/students")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      router.push("/app/students")
    },
  })

  if (isApiError(query.error) && query.error.status === 403) {
    return <NoAccess />
  }
  // 400: not an id (a mistyped link); 404: no such student, or not one of
  // the caller's sections.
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
          href="/app/students"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToStudents")}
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
  if (!overview || !student) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-24" />
        <Skeleton className="h-8" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  const tabs = visibleTabs(overview, permissions)
  const tab: Tab = tabs.includes(tabParam) ? tabParam : "overview"
  const current = overview.currentEnrollment
  const counts: Partial<Record<Tab, number>> = {
    guardians: overview.guardians?.length,
    documents: overview.documents?.count,
    notes: overview.notes?.count,
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center gap-4">
        <Avatar size="lg" className="size-20">
          {student.photoUrl && <AvatarImage src={student.photoUrl} alt="" />}
          <AvatarFallback>{initials(student.fullName)}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-2xl font-semibold">{student.fullName}</h1>
          {student.nameBn && (
            <p lang="bn" className="text-muted-foreground">
              {student.nameBn}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>{t("studentId", { id: student.admissionNumber })}</span>
            {current && (
              <span>
                {t("placement", {
                  className: current.schoolClass?.name ?? "",
                  section: current.section?.name ?? "",
                })}
              </span>
            )}
            {current?.rollNo && (
              <span>{t("roll", { roll: current.rollNo })}</span>
            )}
            <StudentStatusBadge status={student.status} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(permissions, "students:update") && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
          )}
          {can(permissions, "students:update") &&
            nextStatuses(student.status).length > 0 && (
              <Button variant="outline" onClick={() => setChangingStatus(true)}>
                {t("changeStatus")}
              </Button>
            )}
          {can(permissions, "students:update") && student.userId && (
            <PortalSlipButton
              name={student.fullName}
              issue={() => studentPortalSlip(id)}
            />
          )}
          {can(permissions, "students:delete") && (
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

      <Tabs value={tab} onValueChange={(value) => void setTab(value as Tab)}>
        <TabsList
          variant="line"
          aria-label={t("tabsLabel")}
          className="w-full justify-start overflow-x-auto"
        >
          {tabs.map((name) => (
            <TabsTrigger key={name} value={name} className="flex-none">
              {t(`tabs.${name}`)}
              {!!counts[name] && (
                <Badge variant="secondary" className="ml-1">
                  {f.number(counts[name])}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="pt-4">
          <OverviewTab overview={overview} />
        </TabsContent>
        {tabs.includes("guardians") && (
          <TabsContent value="guardians" className="pt-4">
            <GuardiansTab studentId={id} links={overview.guardians ?? []} />
          </TabsContent>
        )}
        {tabs.includes("subjects") && current && (
          <TabsContent value="subjects" className="pt-4">
            {tab === "subjects" && (
              <SubjectsTab studentId={id} enrollment={current} />
            )}
          </TabsContent>
        )}
        {tabs.includes("transfers") && current && (
          <TabsContent value="transfers" className="pt-4">
            {tab === "transfers" && <TransfersTab enrollment={current} />}
          </TabsContent>
        )}
        {tabs.includes("fees") && (
          <TabsContent value="fees" className="pt-4">
            {tab === "fees" && (
              <FeesTab studentId={id} studentName={student.fullName} />
            )}
          </TabsContent>
        )}
        <TabsContent value="addresses" className="pt-4">
          {tab === "addresses" && <AddressesTab studentId={id} />}
        </TabsContent>
        <TabsContent value="contacts" className="pt-4">
          {tab === "contacts" && <ContactsTab studentId={id} />}
        </TabsContent>
        {tabs.includes("documents") && (
          <TabsContent value="documents" className="pt-4">
            {tab === "documents" && <DocumentsTab studentId={id} />}
          </TabsContent>
        )}
        {tabs.includes("medical") && (
          <TabsContent value="medical" className="pt-4">
            {tab === "medical" && (
              <MedicalTab
                studentId={id}
                recorded={overview.medical?.recorded ?? false}
              />
            )}
          </TabsContent>
        )}
        {tabs.includes("notes") && (
          <TabsContent value="notes" className="pt-4">
            {tab === "notes" && <NotesTab studentId={id} />}
          </TabsContent>
        )}
        <TabsContent value="history" className="pt-4">
          <HistoryTab overview={overview} />
        </TabsContent>
      </Tabs>

      <StudentSheet
        open={editing}
        onOpenChange={setEditing}
        student={student}
      />
      <StatusSheet
        open={changingStatus}
        onOpenChange={setChangingStatus}
        studentId={id}
        name={student.fullName}
        status={student.status}
        className={
          current?.status === "active"
            ? (current.schoolClass?.name ?? null)
            : null
        }
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("deleteTitle", { name: student.fullName })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={remove.error ? ta(apiErrorMessage(remove.error)) : null}
        onConfirm={() => remove.mutate()}
      />
    </div>
  )
}
