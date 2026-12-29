"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { MoreHorizontalIcon, PlusIcon, StarIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"

import type { GradingSystem } from "~/api/generated/model"
import {
  gradingSystemRemove,
  gradingSystemUpdate,
  useGradingSystemFindAll,
} from "~/api/generated/tenant-grading"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { NoAccess } from "~/components/no-access"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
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
import { Skeleton } from "~/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs"
import { toast } from "~/components/ui/toast"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { AddSystemSheet } from "./add-system-sheet"
import { ClassGradingTab } from "./class-grading-tab"
import { byMarks, GradeScale, KindLabel } from "./grade-scale"
import { RulesSheet } from "./rules-sheet"
import { ScaleSheet } from "./scale-sheet"

const TABS = ["systems", "classes"] as const
type Tab = (typeof TABS)[number]

/**
 * `/app/exams/grading` (PRD 6.9): the school's grading systems (their
 * grades and rules, made from templates), and which one each class uses in
 * a session.
 */
export function GradingSetup() {
  const t = useTranslations("grading.setup")
  const permissions = usePermissions()
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("systems")
  )
  if (!allows(permissions, { permission: "grading_systems:read" })) {
    return <NoAccess />
  }

  return (
    <Tabs value={tab} onValueChange={(value) => void setTab(value as Tab)}>
      <TabsList variant="line" aria-label={t("tabsLabel")}>
        {TABS.map((name) => (
          <TabsTrigger key={name} value={name} className="flex-none">
            {t(`tabs.${name}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="systems" className="pt-4">
        {tab === "systems" && <SystemsTab />}
      </TabsContent>
      <TabsContent value="classes" className="pt-4">
        {tab === "classes" && <ClassGradingTab />}
      </TabsContent>
    </Tabs>
  )
}

function SystemsTab() {
  const t = useTranslations("grading.setup")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const can = (permission: string) => allows(permissions, { permission })
  const mayEdit = can("grading_systems:update")
  const systems = useGradingSystemFindAll()

  const [adding, setAdding] = useState(false)
  // Kept while a sheet closes, so its text doesn't change under it.
  const [scale, setScale] = useState<Editing>({ open: false, system: null })
  const [rules, setRules] = useState<Editing>({ open: false, system: null })
  const [deleting, setDeleting] = useState<GradingSystem | null>(null)

  const makeDefault = useMutation({
    mutationFn: (system: GradingSystem) =>
      gradingSystemUpdate(system.id, { isDefault: true }),
    onSuccess: async (system) => {
      await invalidateApi(queryClient, "/api/grading-systems")
      toast.add({
        title: t("madeDefault", { name: system.name }),
        type: "success",
        timeout: 4000,
      })
    },
    onError: (error) =>
      toast.add({ title: ta(apiErrorMessage(error)), type: "error" }),
  })
  const remove = useMutation({
    mutationFn: (system: GradingSystem) => gradingSystemRemove(system.id),
    onSuccess: async () => {
      await invalidateApi(queryClient, "/api/grading-systems")
      toast.add({ title: t("deleted"), type: "success", timeout: 4000 })
      setDeleting(null)
    },
  })
  const removeError = !remove.error
    ? null
    : isApiError(remove.error) && remove.error.code === "FOREIGN_KEY_VIOLATION"
      ? t("inUse")
      : ta(apiErrorMessage(remove.error))

  if (systems.isPending) {
    return (
      <div role="status" aria-label={t("loading")}>
        <Skeleton className="h-60" />
      </div>
    )
  }
  if (systems.error) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p>{ta(apiErrorMessage(systems.error))}</p>
        <Button variant="outline" onClick={() => void systems.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }

  const add = can("grading_systems:create") && (
    <Button onClick={() => setAdding(true)}>
      <PlusIcon data-icon="inline-start" />
      {t("add")}
    </Button>
  )
  const ordered = [...systems.data].sort(
    (a, b) => Number(b.isDefault) - Number(a.isDefault)
  )

  return (
    <div className="flex flex-col gap-4">
      {ordered.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
          {add && <EmptyContent>{add}</EmptyContent>}
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="max-w-prose text-sm text-muted-foreground">
              {t("hint")}
            </p>
            {add}
          </div>
          {!ordered[0].isDefault && (
            <Alert>
              <AlertTitle>{t("noDefaultTitle")}</AlertTitle>
              <AlertDescription>{t("noDefaultDescription")}</AlertDescription>
            </Alert>
          )}
          {ordered.map((system) => (
            <section
              key={system.id}
              aria-labelledby={`system-${system.id}`}
              className="flex flex-col gap-4 rounded-xl border p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id={`system-${system.id}`} className="font-medium">
                      {system.name}
                    </h2>
                    {system.isDefault && (
                      <Badge>
                        <StarIcon aria-hidden />
                        {t("default")}
                      </Badge>
                    )}
                  </div>
                  <KindLabel kind={system.kind} bands={system.items ?? []} />
                </div>
                <SystemMenu
                  system={system}
                  onScale={
                    mayEdit ? () => setScale({ open: true, system }) : undefined
                  }
                  onRules={
                    mayEdit ? () => setRules({ open: true, system }) : undefined
                  }
                  onDefault={
                    mayEdit && !system.isDefault
                      ? () => makeDefault.mutate(system)
                      : undefined
                  }
                  // Classes without their own system fall back on the
                  // default, so another has to take its place first.
                  onDelete={
                    can("grading_systems:delete") && !system.isDefault
                      ? () => {
                          remove.reset()
                          setDeleting(system)
                        }
                      : undefined
                  }
                />
              </div>
              <GradeScale
                label={t("scaleLabel", { name: system.name })}
                kind={system.kind}
                bands={byMarks(system.items ?? [])}
              />
              <Rules system={system} />
            </section>
          ))}
        </>
      )}

      <AddSystemSheet open={adding} onOpenChange={setAdding} />
      <ScaleSheet
        open={scale.open}
        onOpenChange={(open) => setScale((s) => ({ ...s, open }))}
        system={scale.system}
      />
      <RulesSheet
        open={rules.open}
        onOpenChange={(open) => setRules((s) => ({ ...s, open }))}
        system={rules.system}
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
        error={removeError}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting)
        }}
      />
    </div>
  )
}

interface Editing {
  open: boolean
  system: GradingSystem | null
}

/** What can be done to a system; nothing at all hides the button. */
function SystemMenu({
  system,
  onScale,
  onRules,
  onDefault,
  onDelete,
}: {
  system: GradingSystem
  onScale?: () => void
  onRules?: () => void
  onDefault?: () => void
  onDelete?: () => void
}) {
  const t = useTranslations("grading.setup")
  if (!onScale && !onRules && !onDefault && !onDelete) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("actionsFor", { name: system.name })}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onScale && (
          <DropdownMenuItem onClick={onScale}>
            {t("editScale")}
          </DropdownMenuItem>
        )}
        {onRules && (
          <DropdownMenuItem onClick={onRules}>
            {t("editRules")}
          </DropdownMenuItem>
        )}
        {onDefault && (
          <DropdownMenuItem onClick={onDefault}>
            {t("makeDefault")}
          </DropdownMenuItem>
        )}
        {onDelete && (
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            {t("delete")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The rules that decide who passes, in words. */
function Rules({ system }: { system: GradingSystem }) {
  const t = useTranslations("grading.setup.rules")
  const f = useSchoolFormat()
  const { rules, kind } = system
  const lines = [
    rules.componentPass && t("componentPass"),
    rules.failedSubjectFailsResult
      ? t("failsResult", { grade: rules.failGrade })
      : t("failKeepsResult"),
    rules.fourthSubject.enabled &&
      (kind === "percentage"
        ? t("fourthNoFail")
        : t("fourth", { point: f.number(rules.fourthSubject.threshold) })),
    kind === "gpa" &&
      rules.gpaCap !== null &&
      t("cap", { gpa: f.number(rules.gpaCap) }),
    rules.grace &&
      t("grace", {
        perSubject: f.number(rules.grace.perSubject),
        total: f.number(rules.grace.total),
      }),
    kind === "percentage" &&
      [...rules.divisions]
        .sort((a, b) => b.minPercent - a.minPercent)
        .map((d) =>
          t("division", { name: d.name, min: f.percent(d.minPercent) })
        )
        .join(", "),
  ].filter((line): line is string => !!line)
  return (
    <ul
      aria-label={t("label", { name: system.name })}
      className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground"
    >
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  )
}
