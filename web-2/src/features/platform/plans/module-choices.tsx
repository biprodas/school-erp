"use client"

import { useTranslations } from "next-intl"

import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"

import type { PlanModule } from "./modules"

/** Modules as checkboxes; `included` ones are on already and can't change. */
export function ModuleChoices({
  legend,
  modules,
  value,
  onChange,
  included = [],
}: {
  legend: string
  modules: readonly PlanModule[]
  value: readonly string[]
  onChange: (modules: PlanModule[]) => void
  included?: readonly string[]
}) {
  const t = useTranslations("admin")
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {modules.map((module) => {
        const given = included.includes(module)
        return (
          <Label key={module} className="flex items-center gap-2.5 font-normal">
            <Checkbox
              checked={given || value.includes(module)}
              disabled={given}
              onCheckedChange={(checked) =>
                // In the catalog's order, whatever was clicked first.
                onChange(
                  modules.filter((m) =>
                    m === module ? checked === true : value.includes(m)
                  )
                )
              }
            />
            {t(`modules.${module}`)}
            {given && (
              <span className="text-muted-foreground">
                {t("plans.included")}
              </span>
            )}
          </Label>
        )
      })}
    </fieldset>
  )
}
