"use client"

import { useQuery } from "@tanstack/react-query"
import { CheckIcon, StarIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"

import {
  applyGradingTemplate,
  deleteGradingSystem,
  gradingSystemsQuery,
  makeDefaultGradingSystem,
  onboardingKeys,
  type GradingSystem,
  type GradingTemplate,
} from "~/features/onboarding/api"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { Spinner } from "~/components/ui/spinner"
import {
  byMarks,
  GradeScale,
  KindLabel,
} from "~/features/grading/components/grade-scale"

import { StepLoadFailed } from "./step-parts"
import { WithTemplates } from "./template-steps"
import { useSetupAction } from "../use-setup-action"

const systemsKey = onboardingKeys.gradingSystems

/**
 * Step 5 (optional): the school's grading systems, the default one drawn
 * as a marks ruler (which marks earn which grade, where the pass mark
 * is), and the templates to add one from, each with its ruler in small.
 * The first one added becomes the default.
 */
export function GradingStep() {
  const t = useTranslations("onboarding.grading")
  const systems = useQuery(gradingSystemsQuery())

  if (systems.isPending) return <Skeleton className="h-48 rounded-lg" />
  if (systems.isError) return <StepLoadFailed retry={systems.refetch} />

  const applied = new Set(systems.data.map((s) => s.templateCode))
  const [main, ...others] = systems.data

  return (
    <div className="flex flex-col gap-6">
      {main && (
        <Section
          title={t("yours", { count: systems.data.length })}
          hint={t("defaultHint")}
        >
          <div className="flex flex-col gap-4">
            <DefaultSystem system={main} />
            {others.length > 0 && (
              <ul className="flex flex-col divide-y rounded-lg border">
                {others.map((system) => (
                  <OtherSystem key={system.id} system={system} />
                ))}
              </ul>
            )}
          </div>
        </Section>
      )}

      <Section
        title={main ? t("addAnother") : t("choose")}
        hint={main ? t("templatesHint") : t("empty")}
      >
        <WithTemplates>
          {(templates) => (
            <ul
              className="flex flex-col divide-y rounded-lg border"
              aria-label={t("listLabel")}
            >
              {templates.grading.map((template, index) => (
                <TemplateOption
                  key={template.code}
                  template={template}
                  recommended={index === 0}
                  applied={applied.has(template.code)}
                />
              ))}
            </ul>
          )}
        </WithTemplates>
      </Section>
    </div>
  )
}

/** A heading in the left column on wide screens, ruled off from the last. */
function Section({
  title,
  hint,
  children,
}: {
  title: string
  hint: string
  children: React.ReactNode
}) {
  return (
    <section className="border-t pt-6 first:border-t-0 first:pt-0 lg:flex">
      <div className="mb-3 flex flex-col gap-0.5 lg:mb-0 lg:w-44 lg:shrink-0 lg:pr-6">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  )
}

/** The default system: its name, what it is, and its full ruler. */
function DefaultSystem({ system }: { system: GradingSystem }) {
  const t = useTranslations("onboarding.grading")
  const bands = byMarks(system.items)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {system.name}
          {system.isDefault && (
            <Badge>
              <StarIcon aria-hidden />
              {t("default")}
            </Badge>
          )}
        </span>
        <KindLabel kind={system.kind} bands={bands} />
      </div>
      <GradeScale
        label={t("scaleLabel", { name: system.name })}
        kind={system.kind}
        bands={bands}
      />
    </div>
  )
}

/** Another of the school's systems: its small ruler, make default, remove. */
function OtherSystem({ system }: { system: GradingSystem }) {
  const t = useTranslations("onboarding.grading")
  const makeDefault = useSetupAction({
    action: () => makeDefaultGradingSystem(system.id),
    invalidate: [systemsKey],
    success: () => t("madeDefault", { name: system.name }),
  })
  const remove = useSetupAction({
    action: () => deleteGradingSystem(system.id),
    invalidate: [systemsKey],
    success: () => t("removed", { name: system.name }),
  })
  const bands = byMarks(system.items)
  const busy = makeDefault.isPending || remove.isPending

  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-col">
          <span className="text-sm font-medium">{system.name}</span>
          <KindLabel kind={system.kind} bands={bands} />
        </span>
        <GradeScale
          label={t("scaleLabel", { name: system.name })}
          kind={system.kind}
          bands={bands}
          compact
        />
      </div>
      {/* The default stays: classes without their own need one. */}
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => makeDefault.mutate(undefined)}
        >
          {makeDefault.isPending ? <Spinner /> : <StarIcon aria-hidden />}
          {t("makeDefault")}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("remove", { name: system.name })}
          title={t("remove", { name: system.name })}
          disabled={busy}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          onClick={() => remove.mutate(undefined)}
        >
          {remove.isPending ? <Spinner /> : <Trash2Icon aria-hidden />}
        </Button>
      </div>
    </li>
  )
}

/** A template: what it is, its small ruler, and "Use this". */
function TemplateOption({
  template,
  recommended,
  applied,
}: {
  template: GradingTemplate
  recommended: boolean
  applied: boolean
}) {
  const t = useTranslations("onboarding.grading")
  const apply = useSetupAction({
    action: applyGradingTemplate,
    invalidate: [systemsKey],
    success: ({ created, gradingSystem }) =>
      !created
        ? t("alreadyApplied")
        : gradingSystem.isDefault
          ? t("appliedDefault", { name: gradingSystem.name })
          : t("applied", { name: gradingSystem.name }),
  })

  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {template.name}
            {recommended && (
              <Badge variant="secondary">{t("recommended")}</Badge>
            )}
          </span>
          <span className="text-sm text-muted-foreground">
            {template.description}
          </span>
        </span>
        <GradeScale
          label={t("templateScaleLabel", { name: template.name })}
          kind={template.kind}
          bands={byMarks(template.bands)}
          compact
        />
      </div>
      {/* A fixed column, so the rulers of the list line up. */}
      <div className="flex shrink-0 sm:w-28 sm:justify-end">
        {applied ? (
          <Badge variant="secondary" className="h-8 px-3">
            <CheckIcon aria-hidden />
            {t("added")}
          </Badge>
        ) : (
          <Button
            variant="outline"
            size="sm"
            disabled={apply.isPending}
            aria-label={`${t("apply")}: ${template.name}`}
            onClick={() => apply.mutate(template.code)}
          >
            {apply.isPending && <Spinner />}
            {t("apply")}
          </Button>
        )}
      </div>
    </li>
  )
}
