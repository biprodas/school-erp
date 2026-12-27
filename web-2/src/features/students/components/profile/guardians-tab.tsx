"use client"

import { useTranslations } from "next-intl"

import type { StudentGuardian } from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"

import { Panel } from "./profile-bits"

/** The student's guardians, main contact first. */
export function GuardiansTab({ links }: { links: StudentGuardian[] }) {
  const t = useTranslations("students.profile")
  const tr = useTranslations("students.relations")
  const sorted = [...links].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary)
  )

  return (
    <Panel id="guardians-heading" title={t("tabs.guardians")}>
      {sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noGuardians")}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {sorted.map((link) => (
            <li
              key={link.id}
              className="flex flex-col gap-1 rounded-lg border p-3"
            >
              <p className="font-medium">{link.guardian.name}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{tr(link.relation)}</span>
                {link.isPrimary && <Badge>{t("primaryGuardian")}</Badge>}
                {link.isEmergency && (
                  <Badge variant="secondary">{t("emergencyGuardian")}</Badge>
                )}
              </p>
              {link.guardian.phone && (
                <a
                  href={`tel:${link.guardian.phone}`}
                  className="text-sm underline-offset-4 hover:underline"
                >
                  {link.guardian.phone}
                </a>
              )}
              {link.guardian.email && (
                <p className="text-sm break-all">{link.guardian.email}</p>
              )}
              <p className="text-sm text-muted-foreground">
                {link.guardian.userId ? t("portalYes") : t("portalNo")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
