"use client"

import { ArrowLeftIcon, ExternalLinkIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import type { OrganizationOverviewDto } from "~/api/generated/model"
import { useOrganizationOverview } from "~/api/generated/platform-organizations"
import { PageHeader } from "~/components/layouts/page-header"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { appConfig } from "~/config/app-config"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { urlOnHost } from "~/lib/tenancy/hosts"

import { usePlatformCan } from "../../access/platform-access"
import { isPlanModule, LIMIT_KEYS, type LimitKey } from "../../plans/modules"
import { useConsoleFormat } from "../../use-console-format"
import { OwnerCard } from "./owner-card"
import { ChangePlanSheet, ExtendTrialSheet, LimitsSheet } from "./plan-sheets"
import { EditSchoolSheet, SchoolStatusSheet } from "./school-sheets"
import { SchoolStatus } from "./school-status"
import { Section } from "./section"

/** `/schools/<id>`: a school's plan, trial, limits and owner. */
export function SchoolDetail({ id }: { id: string }) {
  const t = useTranslations("admin.schools")
  const ta = useTranslations("apiErrors")
  const query = useOrganizationOverview(id)

  return (
    <>
      <Link
        href="/schools"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        {t("title")}
      </Link>
      {query.data ? (
        <School school={query.data} />
      ) : query.error ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert">{ta(apiErrorMessage(query.error))}</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : (
        <Skeleton aria-hidden className="h-96 rounded-xl" />
      )}
    </>
  )
}

function School({ school }: { school: OrganizationOverviewDto }) {
  const t = useTranslations("admin.schools")
  const f = useConsoleFormat()
  const can = usePlatformCan()
  const manages = can("organizations:manage")
  const [editing, setEditing] = useState(false)
  const [changingStatus, setChangingStatus] = useState(false)

  return (
    <>
      <PageHeader title={school.name}>
        <div className="flex flex-wrap gap-2">
          {can("audit:read") && (
            <Link
              href={`/audit-log?school=${school.id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("history")}
            </Link>
          )}
          {manages && (
            <>
              <Button variant="outline" onClick={() => setChangingStatus(true)}>
                {t("statusSheet.title")}
              </Button>
              <Button variant="outline" onClick={() => setEditing(true)}>
                {t("editSheet.title")}
              </Button>
            </>
          )}
        </div>
      </PageHeader>
      {manages && (
        <>
          <EditSchoolSheet
            open={editing}
            onOpenChange={setEditing}
            school={school}
          />
          <SchoolStatusSheet
            open={changingStatus}
            onOpenChange={setChangingStatus}
            school={school}
          />
        </>
      )}
      <dl className="mb-6 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Item label={t("status")}>
          <SchoolStatus status={school.status} />
        </Item>
        <Item label={t("address")}>
          <SchoolLink slug={school.slug} />
        </Item>
        <Item label={t("type")}>{t(`types.${school.type}`)}</Item>
        <Item label={t("district")}>{school.district ?? t("none")}</Item>
        <Item label={t("created")}>{f.date(school.createdAt)}</Item>
        <Item label={t("setup")}>
          {school.onboardingCompletedAt
            ? f.date(school.onboardingCompletedAt)
            : t("setupOpen")}
        </Item>
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <PlanCard school={school} />
        <OwnerCard school={school} />
        <LimitsCard school={school} />
        <Section title={t("modules")}>
          <ModuleList modules={school.modules} addOns={school.addOnModules} />
        </Section>
      </div>
    </>
  )
}

function SchoolLink({ slug }: { slug: string }) {
  const host = `${slug}.${appConfig.rootDomain}`
  return (
    <a
      // The school's own host, on this deployment's scheme and port.
      href={urlOnHost(appConfig.appUrl, host)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 break-all underline underline-offset-4"
    >
      {host}
      <ExternalLinkIcon aria-hidden className="size-3.5 shrink-0" />
    </a>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

function PlanCard({ school }: { school: OrganizationOverviewDto }) {
  const t = useTranslations("admin.schools")
  const tNames = useTranslations("admin.plans.names")
  const f = useConsoleFormat()
  const manages = usePlatformCan()("organizations:manage")
  const [changing, setChanging] = useState(false)
  const [extending, setExtending] = useState(false)
  const trialEnd = school.status === "trial" ? school.trialEndsAt : null

  return (
    <Section
      title={t("plan")}
      actions={
        manages && (
          <>
            <Button variant="outline" onClick={() => setChanging(true)}>
              {t("planSheet.title")}
            </Button>
            {school.status === "trial" && (
              <Button variant="outline" onClick={() => setExtending(true)}>
                {t("trialSheet.title")}
              </Button>
            )}
          </>
        )
      }
    >
      <p className="text-lg font-medium">
        {school.plan?.name ?? tNames("free")}
      </p>
      {trialEnd && (
        <p className="text-muted-foreground">
          {school.onTrial
            ? t("trialUntil", { date: f.date(trialEnd) })
            : t("trialEnded", { date: f.date(trialEnd) })}
        </p>
      )}
      {school.effectivePlanCode !== (school.plan?.code ?? "free") && (
        <p className="text-muted-foreground">
          {t("trialGrants", {
            plan: tNames.has(school.effectivePlanCode as never)
              ? tNames(school.effectivePlanCode as never)
              : school.effectivePlanCode,
          })}
        </p>
      )}
      {manages && (
        <>
          <ChangePlanSheet
            open={changing}
            onOpenChange={setChanging}
            school={school}
          />
          <ExtendTrialSheet
            open={extending}
            onOpenChange={setExtending}
            school={school}
          />
        </>
      )}
    </Section>
  )
}

function LimitsCard({ school }: { school: OrganizationOverviewDto }) {
  const t = useTranslations("admin.schools")
  const tLimits = useTranslations("admin.limits")
  const f = useConsoleFormat()
  const manages = usePlatformCan()("organizations:manage")
  const [editing, setEditing] = useState(false)
  const own = (key: LimitKey) => school.limitOverrides?.[key] !== undefined

  return (
    <Section
      title={t("limits")}
      actions={
        manages && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            {t("limitsSheet.title")}
          </Button>
        )
      }
    >
      <dl className="flex flex-col divide-y">
        {LIMIT_KEYS.map((key) => {
          const limit = school.limits[key]
          const used = Math.ceil(school.usage[key])
          return (
            <div
              key={key}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2"
            >
              <dt className="flex flex-wrap items-center gap-2">
                {tLimits(`names.${key}`)}
                {own(key) && <Badge variant="secondary">{t("ownLimit")}</Badge>}
              </dt>
              <dd
                className={
                  limit !== null && used > limit
                    ? "font-medium text-destructive tabular-nums"
                    : "tabular-nums"
                }
              >
                {limit === null
                  ? t("usedOfUnlimited", { used: f.number(used) })
                  : t("usedOf", {
                      used: f.number(used),
                      limit: f.number(limit),
                    })}
              </dd>
            </div>
          )
        })}
      </dl>
      {manages && (
        <LimitsSheet open={editing} onOpenChange={setEditing} school={school} />
      )}
    </Section>
  )
}

function ModuleList({
  modules,
  addOns,
}: {
  modules: readonly string[]
  addOns: readonly string[]
}) {
  const t = useTranslations("admin")
  return (
    <ul className="flex flex-wrap gap-1.5">
      {modules.filter(isPlanModule).map((module) => (
        <li key={module}>
          <Badge variant={addOns.includes(module) ? "default" : "secondary"}>
            {addOns.includes(module)
              ? t("schools.addOn", { module: t(`modules.${module}`) })
              : t(`modules.${module}`)}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
