"use client"

import { useTranslations } from "next-intl"
import { useState } from "react"

import type { PlanDto } from "~/api/generated/model"
import { usePlatformPlanFindAll } from "~/api/generated/platform-plans"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { usePlatformCan } from "../../access/platform-access"
import { useConsoleFormat } from "../../use-console-format"
import { isPlanModule, LIMIT_KEYS } from "../modules"
import { EditPlanSheet } from "./edit-plan-sheet"

/**
 * `/plans` (PRD 3.3, 6.1): what each plan costs and unlocks. Only super
 * admins change them, as that reaches every school on the plan at once.
 */
export function PlansView() {
  const t = useTranslations("admin.plans")
  const ta = useTranslations("apiErrors")
  const canEdit = usePlatformCan()("plans:manage")
  const query = usePlatformPlanFindAll()
  // Kept after closing, so the sheet doesn't empty while it slides out.
  const [editing, setEditing] = useState<PlanDto | null>(null)
  const [open, setOpen] = useState(false)

  if (query.error) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert">{ta(apiErrorMessage(query.error))}</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t("retry")}
        </Button>
      </div>
    )
  }

  return (
    <>
      {!canEdit && (
        <p className="mb-4 text-sm text-muted-foreground">{t("readOnly")}</p>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {query.data
          ? query.data.plans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                onEdit={
                  canEdit
                    ? () => {
                        setEditing(plan)
                        setOpen(true)
                      }
                    : undefined
                }
              />
            ))
          : Array.from({ length: 4 }, (_, i) => (
              <li key={i}>
                <Skeleton aria-hidden className="h-72 rounded-xl" />
              </li>
            ))}
      </ul>
      {editing && (
        <EditPlanSheet open={open} onOpenChange={setOpen} plan={editing} />
      )}
    </>
  )
}

function PlanCard({ plan, onEdit }: { plan: PlanDto; onEdit?: () => void }) {
  const t = useTranslations("admin")
  const f = useConsoleFormat()

  return (
    <li className="flex flex-col gap-4 rounded-xl border bg-card p-4 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{plan.name}</h2>
          <p className="text-muted-foreground">
            {t("plans.schools", {
              count: plan.schoolCount,
              shown: f.number(plan.schoolCount),
            })}
          </p>
        </div>
        {onEdit && (
          <Button
            variant="outline"
            aria-label={t("plans.editNamed", { plan: plan.name })}
            onClick={onEdit}
          >
            {t("plans.edit")}
          </Button>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <div>
          <dt className="text-muted-foreground">
            {t("plans.pricePerStudent")}
          </dt>
          <dd className="font-medium">{f.money(plan.pricePerStudent)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t("plans.minFee")}</dt>
          <dd className="font-medium">{f.money(plan.minFee)}</dd>
        </div>
        {LIMIT_KEYS.map((key) => {
          const limit = plan.limits[key]
          return (
            <div key={key}>
              <dt className="text-muted-foreground">
                {t(`limits.names.${key}`)}
              </dt>
              <dd className="font-medium">
                {limit === null ? t("limits.unlimited") : f.number(limit)}
              </dd>
            </div>
          )
        })}
      </dl>
      <div className="flex flex-col gap-2">
        <h3 className="text-muted-foreground">{t("plans.modules")}</h3>
        <ul className="flex flex-wrap gap-1.5">
          {plan.modules.filter(isPlanModule).map((module) => (
            <li key={module}>
              <Badge variant="secondary">{t(`modules.${module}`)}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}
