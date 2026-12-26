"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { Term } from "~/api/generated/model"
import { useAcademicYearFindOne } from "~/api/generated/tenant-academic-years"
import { termRemove, useTermFindAll } from "~/api/generated/tenant-terms"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { StatusBadge } from "~/components/status-badge"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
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

import { SessionSheet } from "./session-sheet"
import { TermSheet } from "./term-sheet"

/**
 * `/dashboard/academics/sessions/<id>`: one session, its terms (PRD 6.4:
 * Half-yearly, Annual) and links to its sections, curriculum and
 * teachers.
 */
export function SessionDetail({ id }: { id: string }) {
  const t = useTranslations("academics.terms")
  const ts = useTranslations("academics.sessions")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()

  const query = useAcademicYearFindOne(id, { query: { retry: false } })
  const session = query.data
  useRecordCrumb(session?.name)
  const terms = useTermFindAll(
    { academicYearId: id, limit: 100 },
    { query: { enabled: !!session && can("terms:read") } }
  )

  const [editingSession, setEditingSession] = useState(false)
  const [termSheet, setTermSheet] = useState<{ term: Term | null } | null>(null)
  const [deleting, setDeleting] = useState<Term | null>(null)
  const remove = useMutation({
    mutationFn: (term: Term) => termRemove(term.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/terms")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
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
          href="/dashboard/academics/sessions"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("backToSessions")}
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
  if (!session) {
    return (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-4"
      >
        <Skeleton className="h-20" />
        <Skeleton className="h-40" />
      </div>
    )
  }

  const range = (from: string | null, to: string | null) =>
    from && to ? ts("dateRange", { from: f.date(from), to: f.date(to) }) : "—"
  const scoped = (path: string) => `${path}?session=${session.id}`

  const termMenu = (term: Term) => {
    const update = can("terms:update")
    const del = can("terms:delete")
    if (!update && !del) return null
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("actionsFor", { name: term.name })}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {update && (
            <DropdownMenuItem onClick={() => setTermSheet({ term })}>
              {t("edit")}
            </DropdownMenuItem>
          )}
          {del && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                remove.reset()
                setDeleting(term)
              }}
            >
              {t("delete")}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold">
            {session.name}
            {session.isCurrent && <Badge>{ts("current")}</Badge>}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{range(session.startDate, session.endDate)}</span>
            <StatusBadge status={session.isActive ? "active" : "inactive"} />
          </p>
        </div>
        {can("academic_years:update") && (
          <Button variant="outline" onClick={() => setEditingSession(true)}>
            {t("editSession")}
          </Button>
        )}
      </section>

      <nav aria-label={t("inThisSession")} className="flex flex-wrap gap-2">
        <Link
          href={scoped("/dashboard/academics/classes")}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("sections")}
        </Link>
        <Link
          href={scoped("/dashboard/academics/curriculum")}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("curriculum")}
        </Link>
        <Link
          href={scoped("/dashboard/academics/teachers")}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("teachers")}
        </Link>
      </nav>

      {can("terms:read") && (
        <section
          aria-labelledby="terms-heading"
          className="flex flex-col gap-2 rounded-xl border p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <h2 id="terms-heading" className="font-medium">
                {t("title")}
              </h2>
              <p className="text-sm text-muted-foreground">{t("hint")}</p>
            </div>
            {can("terms:create") && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTermSheet({ term: null })}
              >
                <PlusIcon data-icon="inline-start" />
                {t("add")}
              </Button>
            )}
          </div>
          {terms.isPending ? (
            <div
              role="status"
              aria-label={t("loading")}
              className="flex flex-col gap-2"
            >
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : terms.error ? (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(terms.error))}
            </p>
          ) : terms.data?.items.length ? (
            <ul className="divide-y" aria-label={t("title")}>
              {terms.data.items.map((term) => (
                <li key={term.id} className="flex items-center gap-3 py-2">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{term.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {range(term.startDate, term.endDate)}
                    </span>
                  </span>
                  {termMenu(term)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          )}
        </section>
      )}

      <SessionSheet
        open={editingSession}
        onOpenChange={setEditingSession}
        session={session}
      />
      <TermSheet
        open={termSheet !== null}
        onOpenChange={(open) => {
          if (!open) setTermSheet(null)
        }}
        session={session}
        term={termSheet?.term ?? null}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={t("deleteTitle", { name: deleting?.name ?? "" })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={remove.isPending}
        error={
          remove.error
            ? isApiError(remove.error) && remove.error.code === "TERM_IN_USE"
              ? t("inUse")
              : ta(apiErrorMessage(remove.error))
            : null
        }
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </div>
  )
}
