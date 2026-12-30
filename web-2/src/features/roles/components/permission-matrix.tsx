"use client"

import { useTranslations } from "next-intl"

import type { PermissionGroupDto } from "~/api/generated/model"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { byArea, toggle } from "../permissions"

/**
 * What a role may do, by part of the school: each resource with its
 * actions. Without `onChange` it only lists what is allowed, as text.
 * Keys in the catalog the editor can't give (`grantable`) are off.
 */
export function PermissionMatrix({
  catalog,
  held,
  grantable,
  onChange,
}: {
  catalog: PermissionGroupDto[]
  held: ReadonlySet<string>
  grantable: (key: string) => boolean
  onChange?: (held: Set<string>) => void
}) {
  const t = useTranslations("roles")
  const f = useSchoolFormat()
  const resource = (name: string) =>
    t.has(`resources.${name}` as never)
      ? t(`resources.${name}` as never)
      : name.replaceAll("_", " ")
  const action = (name: string) =>
    t.has(`actions.${name}` as never)
      ? t(`actions.${name}` as never)
      : name.replaceAll("_", " ")

  const areas = byArea(catalog)
    .map(({ area, groups }) => {
      const keys = groups.flatMap((g) => g.permissions.map((p) => p.key))
      return { area, groups, keys, on: keys.filter((k) => held.has(k)).length }
    })
    // Portal keys never mix with staff ones, so they're only ever shown.
    .filter(({ area, on }) => (onChange ? area !== "portal" : on > 0))

  return (
    <Accordion
      multiple
      defaultValue={areas.filter((a) => a.on > 0).map((a) => a.area)}
      className="rounded-xl border bg-card px-4"
    >
      {areas.map(({ area, groups, keys, on }) => {
        const free = keys.filter(grantable)
        const all = free.every((key) => held.has(key))
        return (
          <AccordionItem key={area} value={area}>
            <AccordionTrigger className="items-center gap-3 py-3.5">
              <span>{t(`areas.${area}`)}</span>
              <span className="grow text-right font-normal text-muted-foreground">
                {t("onOf", { on: f.number(on), all: f.number(keys.length) })}
              </span>
            </AccordionTrigger>
            <AccordionContent className="flex flex-col gap-4">
              {onChange && free.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  aria-label={t(all ? "clearAreaOf" : "allowAreaOf", {
                    area: t(`areas.${area}`),
                  })}
                  onClick={() => {
                    const next = new Set(held)
                    for (const key of free) {
                      if (all) next.delete(key)
                      else next.add(key)
                    }
                    onChange(next)
                  }}
                >
                  {t(all ? "clearArea" : "allowArea")}
                </Button>
              )}
              {groups.map((group) => {
                if (!onChange) {
                  const allowed = group.permissions.filter((p) =>
                    held.has(p.key)
                  )
                  if (!allowed.length) return null
                  return (
                    <p
                      key={group.resource}
                      className="grid gap-x-4 sm:grid-cols-[14rem_1fr]"
                    >
                      <span className="font-medium">
                        {resource(group.resource)}
                      </span>
                      <span>
                        {allowed.map((p) => action(p.action)).join(" · ")}
                      </span>
                    </p>
                  )
                }
                return (
                  <fieldset
                    key={group.resource}
                    className="grid gap-x-4 gap-y-2 sm:grid-cols-[14rem_1fr]"
                  >
                    {/* A legend can't sit in a grid cell itself. */}
                    <legend className="sr-only">
                      {resource(group.resource)}
                    </legend>
                    <span aria-hidden className="font-medium">
                      {resource(group.resource)}
                    </span>
                    <div className="flex flex-wrap gap-x-5 gap-y-3">
                      {group.permissions.map((p) => (
                        <Label key={p.key} className="gap-2 font-normal">
                          <Checkbox
                            checked={held.has(p.key)}
                            disabled={!grantable(p.key)}
                            onCheckedChange={(on) =>
                              onChange(toggle(held, group, p.key, on === true))
                            }
                          />
                          {action(p.action)}
                        </Label>
                      ))}
                    </div>
                  </fieldset>
                )
              })}
            </AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
