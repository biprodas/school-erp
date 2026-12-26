"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryState } from "nuqs"
import { useState, type FormEvent } from "react"

import type { ClassSubject, ClassSubjectGroup } from "~/api/generated/model"
import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import {
  classSubjectGroupCreate,
  classSubjectGroupRemove,
  useClassSubjectGroupFindAll,
} from "~/api/generated/tenant-class-subject-groups"
import {
  classSubjectRemove,
  useClassSubjectFindAll,
} from "~/api/generated/tenant-class-subjects"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  subjectGroupCreate,
  useSubjectGroupFindAll,
} from "~/api/generated/tenant-subject-groups"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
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
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Input } from "~/components/ui/input"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { ClassPicker, SessionPicker } from "~/features/pickers/pickers"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { CLASS_SUBJECT_TYPES } from "../schemas"
import { ClassSubjectSheet } from "./class-subject-sheet"

const TYPE_ORDER = new Map<string, number>(
  CLASS_SUBJECT_TYPES.map((type, i) => [type, i])
)

/**
 * `/dashboard/academics/curriculum`: what a class is taught in a session
 * (PRD 6.4): subjects with how they're taken, their group and marks, and
 * the subject groups the class offers. Session and class are in the URL.
 */
export function CurriculumBoard() {
  const t = useTranslations("academics.curriculum")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const queryClient = useQueryClient()

  const [sessionParam, setSession] = useQueryState("session", parseAsString)
  const [classParam, setClass] = useQueryState("class", parseAsString)
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const noCurrent =
    isApiError(current.error) && current.error.code === "NO_CURRENT_SESSION"
  const yearId = sessionParam ?? current.data?.id ?? null
  const classes = useClassFindAll({ limit: 100 })
  const classId = classParam ?? classes.data?.items[0]?.id ?? null
  const schoolClass = classes.data?.items.find((c) => c.id === classId)
  const ready = !!yearId && !!classId

  const subjects = useClassSubjectFindAll(
    {
      classId: classId ?? undefined,
      academicYearId: yearId ?? undefined,
      limit: 100,
    },
    { query: { enabled: ready } }
  )
  const sorted = [...(subjects.data?.items ?? [])].sort(
    (a, b) =>
      (TYPE_ORDER.get(a.subjectType) ?? 9) -
        (TYPE_ORDER.get(b.subjectType) ?? 9) ||
      (a.subject?.name ?? "").localeCompare(b.subject?.name ?? "")
  )

  const [sheet, setSheet] = useState<{
    open: boolean
    classSubject: ClassSubject | null
  }>({ open: false, classSubject: null })
  const [removing, setRemoving] = useState<ClassSubject | null>(null)
  const remove = useMutation({
    mutationFn: (cs: ClassSubject) => classSubjectRemove(cs.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/class-subjects")
      toast.add({ title: t("removed"), type: "success", timeout: 4000 })
      setRemoving(null)
    },
  })

  if (isApiError(subjects.error) && subjects.error.status === 403) {
    return <NoAccess />
  }

  const pickers = (
    <div className="flex flex-wrap items-end gap-3">
      <SessionPicker
        className="w-full sm:w-56"
        label={t("session")}
        value={yearId}
        onChange={(id) => void setSession(id)}
      />
      <ClassPicker
        className="w-full sm:w-56"
        label={t("class")}
        value={classId}
        onChange={(id) => void setClass(id)}
      />
      {ready && can("class_subjects:create") && (
        <Button
          className="sm:ml-auto"
          onClick={() => setSheet({ open: true, classSubject: null })}
        >
          <PlusIcon data-icon="inline-start" />
          {t("add")}
        </Button>
      )}
    </div>
  )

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
  } else if (classes.data && !classes.data.items.length) {
    body = (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("noClassesTitle")}</EmptyTitle>
          <EmptyDescription>{t("noClassesDescription")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link
            href="/dashboard/academics/classes"
            className={buttonVariants()}
          >
            {t("goToClasses")}
          </Link>
        </EmptyContent>
      </Empty>
    )
  } else if (!ready || subjects.isPending) {
    body = (
      <div
        role="status"
        aria-label={t("loading")}
        className="flex flex-col gap-2"
      >
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  } else if (!sorted.length) {
    body = (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>
            {t("emptyTitle", { className: schoolClass?.name ?? "" })}
          </EmptyTitle>
          <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  } else {
    body = (
      <ul
        aria-label={t("subjectsOf", { className: schoolClass?.name ?? "" })}
        className="flex flex-col divide-y rounded-xl border"
      >
        {sorted.map((cs) => (
          <li key={cs.id}>
            <SubjectRow
              classSubject={cs}
              canEdit={can("class_subjects:update")}
              canRemove={can("class_subjects:delete")}
              onEdit={() => setSheet({ open: true, classSubject: cs })}
              onRemove={() => {
                remove.reset()
                setRemoving(cs)
              }}
            />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {pickers}
      {body}
      {ready && (
        <OfferedGroups
          classId={classId}
          academicYearId={yearId}
          className={schoolClass?.name ?? ""}
          canOffer={can("class_subject_groups:create")}
          canWithdraw={can("class_subject_groups:delete")}
          canCreate={
            can("subject_groups:create") && can("class_subject_groups:create")
          }
        />
      )}
      {ready && (
        <ClassSubjectSheet
          open={sheet.open}
          onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
          classSubject={sheet.classSubject}
          classId={classId}
          className={schoolClass?.name ?? ""}
          academicYearId={yearId}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title={t("removeTitle", {
          subject: removing?.subject?.name ?? "",
          className: schoolClass?.name ?? "",
        })}
        description={t("removeDescription")}
        confirmLabel={t("remove")}
        pending={remove.isPending}
        error={
          remove.error
            ? isApiError(remove.error) &&
              remove.error.code === "CLASS_SUBJECT_IN_EXAMS"
              ? t("inExams")
              : isApiError(remove.error) &&
                  remove.error.code === "CLASS_SUBJECT_HAS_TEACHERS"
                ? t("hasTeachers")
                : ta(apiErrorMessage(remove.error))
            : null
        }
        onConfirm={() => {
          if (removing) remove.mutate(removing)
        }}
      />
    </div>
  )
}

function SubjectRow({
  classSubject: cs,
  canEdit,
  canRemove,
  onEdit,
  onRemove,
}: {
  classSubject: ClassSubject
  canEdit: boolean
  canRemove: boolean
  onEdit: () => void
  onRemove: () => void
}) {
  const t = useTranslations("academics.curriculum")
  const name = cs.subject?.name ?? ""
  const parts = cs.components ?? []
  const total = parts.length
    ? parts.reduce((n, c) => n + c.fullMarks, 0)
    : cs.fullMarks

  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {name}
          <Badge
            variant={cs.subjectType === "compulsory" ? "secondary" : "outline"}
          >
            {t(
              `types.${cs.subjectType as (typeof CLASS_SUBJECT_TYPES)[number]}`
            )}
          </Badge>
          {cs.subjectGroup && (
            <Badge variant="outline">{cs.subjectGroup.name}</Badge>
          )}
        </span>
        <span className="text-sm text-muted-foreground">
          {[
            parts.length
              ? parts
                  .map(
                    (p) =>
                      `${t(`components.${p.component as "cq"}`)} ${p.fullMarks}`
                  )
                  .join(" · ")
              : null,
            total != null ? t("fullOf", { n: total }) : null,
            cs.passMarks != null ? t("passOf", { n: cs.passMarks }) : null,
            cs.weeklyClasses != null
              ? t("weekly", { n: cs.weeklyClasses })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {(canEdit || canRemove) && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("actionsFor", { name })}
              />
            }
          >
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canEdit && (
              <DropdownMenuItem onClick={onEdit}>{t("edit")}</DropdownMenuItem>
            )}
            {canRemove && (
              <DropdownMenuItem variant="destructive" onClick={onRemove}>
                {t("remove")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

/**
 * The subject groups a class offers in a session (Science, Commerce, …),
 * which students choose between. Add an existing group, or name a new one.
 */
function OfferedGroups({
  classId,
  academicYearId,
  className,
  canOffer,
  canWithdraw,
  canCreate,
}: {
  classId: string
  academicYearId: string
  className: string
  canOffer: boolean
  canWithdraw: boolean
  canCreate: boolean
}) {
  const t = useTranslations("academics.curriculum")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const offered = useClassSubjectGroupFindAll({
    classId,
    academicYearId,
    limit: 100,
  })
  const groups = useSubjectGroupFindAll({ limit: 100, isActive: true })
  const offeredIds = new Set(
    (offered.data?.items ?? []).map((o) => o.subjectGroupId)
  )
  const available = (groups.data?.items ?? []).filter(
    (g) => !offeredIds.has(g.id)
  )
  const [choice, setChoice] = useState("")
  const [newName, setNewName] = useState<string | null>(null)

  const refresh = () =>
    invalidateApi(
      queryClient,
      "/api/class-subject-groups",
      "/api/subject-groups"
    )
  const offer = useMutation({
    mutationFn: (subjectGroupId: string) =>
      classSubjectGroupCreate({ classId, academicYearId, subjectGroupId }),
    onSuccess: async () => {
      await refresh()
      setChoice("")
    },
  })
  const create = useMutation({
    mutationFn: async (name: string) => {
      const group = await subjectGroupCreate({ name })
      return classSubjectGroupCreate({
        classId,
        academicYearId,
        subjectGroupId: group.id,
      })
    },
    onSuccess: async () => {
      await refresh()
      setNewName(null)
    },
  })
  const withdraw = useMutation({
    mutationFn: (link: ClassSubjectGroup) => classSubjectGroupRemove(link.id),
    onSuccess: refresh,
  })

  const failure = (error: unknown) =>
    isApiError(error) && error.code === "SUBJECT_GROUP_NAME_TAKEN"
      ? t("groupNameTaken")
      : isApiError(error) && error.code === "CLASS_SUBJECT_GROUP_EXISTS"
        ? t("groupAlreadyOffered")
        : ta(apiErrorMessage(error))
  const error = offer.error ?? create.error ?? withdraw.error

  function submitNew(event: FormEvent) {
    event.preventDefault()
    const name = newName?.trim()
    if (name) create.mutate(name)
  }

  return (
    <section aria-labelledby="offered-groups" className="flex flex-col gap-3">
      <div>
        <h2 id="offered-groups" className="font-medium">
          {t("groupsTitle", { className })}
        </h2>
        <p className="text-sm text-muted-foreground">{t("groupsHint")}</p>
      </div>
      {offered.data?.items.length ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={t("groupsTitle", { className })}
        >
          {offered.data.items.map((link) => (
            <li key={link.id}>
              <Badge variant="secondary" className="gap-1 pr-1">
                {link.subjectGroup?.name}
                {canWithdraw && (
                  <button
                    type="button"
                    className="rounded-sm p-0.5 hover:bg-foreground/10"
                    aria-label={t("withdrawGroup", {
                      name: link.subjectGroup?.name ?? "",
                    })}
                    onClick={() => withdraw.mutate(link)}
                  >
                    <XIcon className="size-3" />
                  </button>
                )}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("noGroups")}</p>
      )}
      {(canOffer || canCreate) && (
        <div className="flex flex-wrap items-end gap-2">
          {canOffer && available.length > 0 && (
            <>
              <label className="sr-only" htmlFor="offer-group">
                {t("offerGroup")}
              </label>
              <NativeSelect
                id="offer-group"
                size="sm"
                className="w-48"
                value={choice}
                onChange={(event) => setChoice(event.target.value)}
              >
                <NativeSelectOption value="">
                  {t("chooseGroup")}
                </NativeSelectOption>
                {available.map((group) => (
                  <NativeSelectOption key={group.id} value={group.id}>
                    {group.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Button
                size="sm"
                variant="outline"
                disabled={!choice || offer.isPending}
                onClick={() => offer.mutate(choice)}
              >
                {t("offer")}
              </Button>
            </>
          )}
          {!canCreate ? null : newName === null ? (
            <Button size="sm" variant="ghost" onClick={() => setNewName("")}>
              <PlusIcon data-icon="inline-start" />
              {t("newGroup")}
            </Button>
          ) : (
            <form onSubmit={submitNew} className="flex gap-2">
              <label className="sr-only" htmlFor="new-group">
                {t("newGroupName")}
              </label>
              <Input
                id="new-group"
                autoFocus
                className="h-8 w-44"
                placeholder={t("newGroupPlaceholder")}
                maxLength={120}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setNewName(null)
                }}
              />
              <Button
                type="submit"
                size="sm"
                disabled={!newName.trim() || create.isPending}
              >
                {t("offer")}
              </Button>
            </form>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {failure(error)}
        </p>
      )}
    </section>
  )
}
