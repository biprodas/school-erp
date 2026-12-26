"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState, type FormEvent } from "react"

import type { Class, Section } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import { classRemove, useClassFindAll } from "~/api/generated/tenant-classes"
import {
  sectionCreate,
  sectionFindAll,
  sectionRemove,
} from "~/api/generated/tenant-sections"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { nextSectionName } from "~/features/onboarding/steps"
import { SessionPicker } from "~/features/pickers/pickers"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { ClassSheet } from "./class-sheet"
import { SectionSheet } from "./section-sheet"

const PAGE = 100

/**
 * Every section of a session, all pages: a large school can have more
 * than the backend's page of 100. Keyed under `/api/sections`, so
 * `invalidateApi(queryClient, "/api/sections")` refreshes it.
 */
export function useSessionSections(academicYearId: string | null) {
  return useQuery({
    queryKey: ["/api/sections", { academicYearId, all: true }],
    enabled: !!academicYearId,
    queryFn: async ({ signal }) => {
      const sections: Section[] = []
      for (let page = 1; ; page++) {
        const { items, meta } = await sectionFindAll(
          { academicYearId: academicYearId!, page, limit: PAGE },
          { signal }
        )
        sections.push(...items)
        if (page >= meta.totalPages) return sections
      }
    },
  })
}

/**
 * `/dashboard/academics/classes`: the classes (permanent) with their
 * sections in one session (PRD 6.4). The session is in the URL and
 * defaults to the current one.
 */
export function ClassesBoard() {
  const t = useTranslations("academics.classes")
  const ts = useTranslations("academics.sections")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()

  const [sessionParam, setSession] = useQueryState("session", parseAsString)
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const noCurrent =
    isApiError(current.error) && current.error.code === "NO_CURRENT_SESSION"
  const yearId = sessionParam ?? current.data?.id ?? null

  const classes = useClassFindAll({ limit: PAGE })
  const sections = useSessionSections(yearId)
  const byClass = new Map<string, Section[]>()
  for (const section of sections.data ?? []) {
    byClass.set(section.classId, [
      ...(byClass.get(section.classId) ?? []),
      section,
    ])
  }

  const [classSheet, setClassSheet] = useState<{
    open: boolean
    schoolClass: Class | null
  }>({ open: false, schoolClass: null })
  const [editingSection, setEditingSection] = useState<Section | null>(null)
  const [deletingClass, setDeletingClass] = useState<Class | null>(null)
  const [deletingSection, setDeletingSection] = useState<Section | null>(null)

  const removeClass = useMutation({
    mutationFn: (schoolClass: Class) => classRemove(schoolClass.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/classes", "/api/sections")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeletingClass(null)
    },
  })
  const removeSection = useMutation({
    mutationFn: (section: Section) => sectionRemove(section.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/sections")
      toast.add({ title: ts("deleted"), type: "success", timeout: 4000 })
      setDeletingSection(null)
    },
  })
  const failure = (error: unknown) => {
    if (isApiError(error) && error.code === "CLASS_HAS_STUDENTS") {
      return t("hasStudents")
    }
    if (isApiError(error) && error.code === "SECTION_HAS_STUDENTS") {
      return ts("hasStudents")
    }
    return ta(apiErrorMessage(error))
  }

  const addClass = can("classes:create") && (
    <Button onClick={() => setClassSheet({ open: true, schoolClass: null })}>
      <PlusIcon data-icon="inline-start" />
      {t("add")}
    </Button>
  )

  if (isApiError(classes.error) && classes.error.status === 403) {
    return <NoAccess />
  }

  let body
  if (noCurrent && !sessionParam) {
    body = (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("noSessionTitle")}</EmptyTitle>
          <EmptyDescription>{t("noSessionDescription")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            href="/dashboard/academics/sessions"
            className={buttonVariants()}
          >
            {t("goToSessions")}
          </Link>
        </EmptyContent>
      </Empty>
    )
  } else if (classes.isPending || (yearId && sections.isPending)) {
    body = (
      <div
        role="status"
        aria-label={t("loading")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    )
  } else if (!classes.data?.items.length) {
    body = (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
        </EmptyHeader>
        {addClass && <EmptyContent>{addClass}</EmptyContent>}
      </Empty>
    )
  } else {
    body = (
      <ul
        aria-label={t("caption")}
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {classes.data.items.map((schoolClass) => (
          <li key={schoolClass.id}>
            <ClassCard
              schoolClass={schoolClass}
              sections={byClass.get(schoolClass.id) ?? []}
              academicYearId={yearId}
              canEditClass={can("classes:update")}
              canDeleteClass={can("classes:delete")}
              canAddSection={can("sections:create")}
              canEditSection={can("sections:update")}
              canDeleteSection={can("sections:delete")}
              onEditClass={() => setClassSheet({ open: true, schoolClass })}
              onDeleteClass={() => {
                removeClass.reset()
                setDeletingClass(schoolClass)
              }}
              onEditSection={(section) =>
                setEditingSection({ ...section, schoolClass })
              }
              onDeleteSection={(section) => {
                removeSection.reset()
                setDeletingSection({ ...section, schoolClass })
              }}
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SessionPicker
          className="w-full sm:w-64"
          label={t("session")}
          value={yearId}
          onChange={(id) => void setSession(id)}
        />
        {addClass}
      </div>
      {body}
      <ClassSheet
        open={classSheet.open}
        onOpenChange={(open) => setClassSheet((s) => ({ ...s, open }))}
        schoolClass={classSheet.schoolClass}
      />
      <SectionSheet
        open={editingSection !== null}
        onOpenChange={(open) => {
          if (!open) setEditingSection(null)
        }}
        section={editingSection}
      />
      <ConfirmDialog
        open={deletingClass !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingClass(null)
        }}
        title={t("deleteTitle", { name: deletingClass?.name ?? "" })}
        description={t("deleteDescription")}
        confirmLabel={t("delete")}
        pending={removeClass.isPending}
        error={removeClass.error ? failure(removeClass.error) : null}
        onConfirm={() => {
          if (deletingClass) removeClass.mutate(deletingClass)
        }}
      />
      <ConfirmDialog
        open={deletingSection !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingSection(null)
        }}
        title={ts("deleteTitle", {
          className: deletingSection?.schoolClass?.name ?? "",
          section: deletingSection?.name ?? "",
        })}
        description={ts("deleteDescription")}
        confirmLabel={ts("delete")}
        pending={removeSection.isPending}
        error={removeSection.error ? failure(removeSection.error) : null}
        onConfirm={() => {
          if (deletingSection) removeSection.mutate(deletingSection)
        }}
      />
    </div>
  )
}

function ClassCard({
  schoolClass,
  sections,
  academicYearId,
  canEditClass,
  canDeleteClass,
  canAddSection,
  canEditSection,
  canDeleteSection,
  onEditClass,
  onDeleteClass,
  onEditSection,
  onDeleteSection,
}: {
  schoolClass: Class
  sections: Section[]
  academicYearId: string | null
  canEditClass: boolean
  canDeleteClass: boolean
  canAddSection: boolean
  canEditSection: boolean
  canDeleteSection: boolean
  onEditClass: () => void
  onDeleteClass: () => void
  onEditSection: (section: Section) => void
  onDeleteSection: (section: Section) => void
}) {
  const t = useTranslations("academics.classes")
  const ts = useTranslations("academics.sections")

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {schoolClass.name}
          {!schoolClass.isActive && (
            <Badge variant="outline">{t("inactive")}</Badge>
          )}
        </CardTitle>
        {(canEditClass || canDeleteClass) && (
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("actionsFor", { name: schoolClass.name })}
                  />
                }
              >
                <MoreHorizontalIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canEditClass && (
                  <DropdownMenuItem onClick={onEditClass}>
                    {t("edit")}
                  </DropdownMenuItem>
                )}
                {canDeleteClass && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={onDeleteClass}
                  >
                    {t("delete")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {sections.length ? (
          <ul
            aria-label={ts("of", { className: schoolClass.name })}
            className="flex flex-wrap gap-2"
          >
            {sections.map((section) => (
              <li key={section.id}>
                <SectionChip
                  section={section}
                  className={schoolClass.name}
                  canEdit={canEditSection}
                  canDelete={canDeleteSection}
                  onEdit={() => onEditSection(section)}
                  onDelete={() => onDeleteSection(section)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{ts("none")}</p>
        )}
        {canAddSection && academicYearId && (
          <AddSection
            schoolClass={schoolClass}
            academicYearId={academicYearId}
            existing={sections.map((s) => s.name)}
          />
        )}
      </CardContent>
    </Card>
  )
}

function SectionChip({
  section,
  className,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}: {
  section: Section
  className: string
  canEdit: boolean
  canDelete: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const ts = useTranslations("academics.sections")
  const label = (
    <>
      {section.name}
      {section.shift && (
        <span className="text-muted-foreground">· {section.shift.name}</span>
      )}
    </>
  )
  if (!canEdit && !canDelete) {
    return <Badge variant="secondary">{label}</Badge>
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="secondary"
            size="sm"
            aria-label={ts("actionsFor", {
              className,
              section: section.name,
            })}
          />
        }
      >
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {canEdit && (
          <DropdownMenuItem onClick={onEdit}>{ts("edit")}</DropdownMenuItem>
        )}
        {canDelete && (
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            {ts("delete")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * "Add section" opens a name field, filled with the next letter
 * (A, B → C); Enter saves it. Errors show under the field.
 */
function AddSection({
  schoolClass,
  academicYearId,
  existing,
}: {
  schoolClass: Class
  academicYearId: string
  existing: string[]
}) {
  const ts = useTranslations("academics.sections")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const [name, setName] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: (value: string) =>
      sectionCreate({ academicYearId, classId: schoolClass.id, name: value }),
    onSuccess: async (section) => {
      await invalidateApi(queryClient, "/api/sections")
      toast.add({
        title: ts("added", {
          className: schoolClass.name,
          section: section.name,
        }),
        type: "success",
        timeout: 4000,
      })
      setName(null)
    },
  })

  if (name === null) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => {
          create.reset()
          setName(nextSectionName(existing))
        }}
      >
        <PlusIcon data-icon="inline-start" />
        {ts("add")}
      </Button>
    )
  }

  const trimmed = name.trim()
  const error = create.error
    ? isApiError(create.error) && create.error.code === "SECTION_NAME_TAKEN"
      ? ts("nameTaken")
      : ta(apiErrorMessage(create.error))
    : null
  const fieldId = `new-section-${schoolClass.id}`

  function submit(event: FormEvent) {
    event.preventDefault()
    if (trimmed) create.mutate(trimmed)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor={fieldId} className="sr-only">
        {ts("newName", { className: schoolClass.name })}
      </label>
      <div className="flex gap-2">
        <Input
          id={fieldId}
          autoFocus
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setName(null)
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className="h-8"
        />
        <Button type="submit" size="sm" disabled={!trimmed || create.isPending}>
          {create.isPending ? ts("saving") : ts("save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setName(null)}
          disabled={create.isPending}
        >
          {ts("cancel")}
        </Button>
      </div>
      {error && (
        <p
          id={`${fieldId}-error`}
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      )}
    </form>
  )
}
