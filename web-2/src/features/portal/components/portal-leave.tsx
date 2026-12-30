"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon, PaperclipIcon, PlaneIcon, PlusIcon } from "lucide-react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import type {
  PortalLeaveRequestDto,
  StudentLeaveStatus,
} from "~/api/generated/model"
import {
  portalAttachToLeave,
  portalCancelLeave,
  portalLeaveAttachment,
  usePortalLeaves,
} from "~/api/generated/tenant-portal"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { childName } from "~/features/portal/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { withChild } from "../portal-nav"
import { useSelectedChild } from "../use-selected-child"
import { LoadFailed, NoChildren } from "./portal-states"

// The form and what else opens on a tap load then: families read this
// page on slow phones.
const LeaveForm = dynamic(
  () => import("./portal-leave-form").then((m) => m.PortalLeaveForm),
  { ssr: false }
)
const ConfirmDialog = dynamic(
  () => import("~/components/confirm-dialog").then((m) => m.ConfirmDialog),
  { ssr: false }
)
const FileDrop = dynamic(
  () => import("~/components/file-drop").then((m) => m.FileDrop),
  { ssr: false }
)

const BADGE: Record<
  StudentLeaveStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "outline",
  approved: "default",
  rejected: "destructive",
  cancelled: "secondary",
}

/**
 * `/student/attendance/leave` (PRD 6.14): asks for a child's leave, which
 * the class teacher decides, and follows the requests made so far. One
 * nobody has decided yet can still take a file or be withdrawn.
 */
export function PortalLeave() {
  const t = useTranslations("portal.leave")
  const locale = useLocale()
  const { children, child } = useSelectedChild()
  // The form stays mounted once opened, so it can close smoothly.
  const [form, setForm] = useState({ needed: false, open: false })

  if (children.isPending) return <LeaveSkeleton />
  if (children.isError) return <LoadFailed retry={children.refetch} />
  if (!child) return <NoChildren />
  const name = childName(child, locale)
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col items-start gap-3">
        <Link
          href={withChild("/student/attendance", child.studentId)}
          className={buttonVariants({ variant: "ghost", className: "-ml-2" })}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          {t("back")}
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            {t("title")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {child.enrollment
              ? t("description", { name })
              : t("notEnrolled", { name })}
          </p>
        </div>
        {child.enrollment && (
          <Button onClick={() => setForm({ needed: true, open: true })}>
            <PlusIcon data-icon="inline-start" />
            {t("apply")}
          </Button>
        )}
      </header>
      {/* Keyed: another child starts from their own loading state. */}
      <Requests key={child.studentId} studentId={child.studentId} />
      {form.needed && (
        <LeaveForm
          key={`form-${child.studentId}`}
          studentId={child.studentId}
          name={name}
          open={form.open}
          onOpenChange={(open) => setForm({ needed: true, open })}
        />
      )}
    </div>
  )
}

function Requests({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.leave")
  const query = usePortalLeaves(studentId, { limit: 100 })
  if (query.isPending) return <Skeleton aria-hidden className="h-48" />
  if (query.isError) return <LoadFailed retry={query.refetch} />
  if (!query.data.items.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PlaneIcon />
          </EmptyMedia>
          <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("emptyBody")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <ul
      aria-label={t("list")}
      className="flex flex-col divide-y rounded-xl border bg-card"
    >
      {query.data.items.map((leave) => (
        <Request key={leave.id} studentId={studentId} leave={leave} />
      ))}
    </ul>
  )
}

function Request({
  studentId,
  leave,
}: {
  studentId: string
  leave: PortalLeaveRequestDto
}) {
  const t = useTranslations("portal.leave")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [asking, setAsking] = useState({ needed: false, open: false })
  const pending = leave.status === "pending"
  const days =
    leave.fromDate === leave.toDate
      ? f.date(leave.fromDate)
      : t("range", { from: f.date(leave.fromDate), to: f.date(leave.toDate) })

  const refresh = () =>
    invalidateApi(queryClient, `/api/portal/children/${studentId}/leave`)
  const errorText = (error: unknown) =>
    isApiError(error) && error.code === "LEAVE_NOT_PENDING"
      ? t("errors.notPending")
      : ta(apiErrorMessage(error))

  const attach = useMutation({
    mutationFn: (file: File) =>
      portalAttachToLeave(studentId, leave.id, { file }),
    onSuccess: async () => {
      await refresh()
      setAdding(false)
    },
  })
  const openFile = useMutation({
    mutationFn: () => portalLeaveAttachment(studentId, leave.id),
    onSuccess: ({ url }) => window.open(url, "_blank", "noopener"),
    onError: (error) => toast.add({ title: errorText(error), type: "error" }),
  })
  const withdraw = useMutation({
    mutationFn: () => portalCancelLeave(studentId, leave.id),
    onSuccess: async () => {
      setAsking({ needed: true, open: false })
      toast.add({ title: t("withdrawn"), type: "success", timeout: 4000 })
      await refresh()
    },
  })

  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-base font-medium">{days}</span>
        <Badge variant={BADGE[leave.status]}>
          {t(`statuses.${leave.status}`)}
        </Badge>
      </div>
      <p className="break-words whitespace-pre-line">{leave.reason}</p>
      {leave.decisionNote && (
        <p className="break-words whitespace-pre-line">
          <span className="text-muted-foreground">{t("teacherNote")}</span>{" "}
          {leave.decisionNote}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {leave.decidedAt
          ? t("decided", { date: f.date(leave.decidedAt) })
          : t("asked", { date: f.date(leave.createdAt) })}
      </p>
      {(leave.hasAttachment || pending) && (
        <div className="flex flex-wrap gap-2">
          {leave.hasAttachment ? (
            <Button
              variant="outline"
              size="sm"
              focusableWhenDisabled
              disabled={openFile.isPending}
              onClick={() => openFile.mutate()}
            >
              <PaperclipIcon data-icon="inline-start" />
              {t("openFile")}
            </Button>
          ) : (
            !adding && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAdding(true)}
              >
                <PaperclipIcon data-icon="inline-start" />
                {t("addFile")}
              </Button>
            )
          )}
          {pending && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setAsking({ needed: true, open: true })}
            >
              {t("withdraw")}
            </Button>
          )}
        </div>
      )}
      {adding && pending && !leave.hasAttachment && (
        <FileDrop
          purpose="attachment"
          label={t("chooseFile")}
          uploading={attach.isPending}
          error={attach.error ? errorText(attach.error) : null}
          onFile={(file) => attach.mutate(file)}
        />
      )}
      {asking.needed && (
        <ConfirmDialog
          open={asking.open}
          onOpenChange={(open) => {
            withdraw.reset()
            setAsking({ needed: true, open })
          }}
          title={t("withdrawTitle", { days })}
          description={t("withdrawBody")}
          confirmLabel={t("withdraw")}
          pending={withdraw.isPending}
          error={withdraw.error ? errorText(withdraw.error) : null}
          onConfirm={() => withdraw.mutate()}
        />
      )}
    </li>
  )
}

function LeaveSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-48 rounded-xl" />
    </div>
  )
}
