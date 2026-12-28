"use client"

import { useTranslations } from "next-intl"

import { CorrectionSource } from "~/api/generated/model"
import { useAttendanceCorrections } from "~/api/generated/tenant-attendance"
import { useSchoolFormat } from "~/features/settings/use-school-format"

/** Who changed which saved status in a register, when and why. */
export function Corrections({
  sectionId,
  date,
  periodId,
  label,
}: {
  sectionId: string
  date: string
  periodId: string | null
  label: (code: string) => string
}) {
  const t = useTranslations("attendance.register")
  const f = useSchoolFormat()
  const query = useAttendanceCorrections(sectionId, {
    date,
    ...(periodId && { periodId }),
  })
  const rows = query.data ?? []
  if (rows.length === 0) return null

  return (
    <section
      aria-labelledby="corrections-title"
      className="flex flex-col gap-2"
    >
      <h3 id="corrections-title" className="text-sm font-medium">
        {t("corrections")}
      </h3>
      <ul className="flex flex-col gap-2 text-sm">
        {rows.map((c) => (
          <li key={c.id} className="rounded-lg border p-3">
            <p>
              <span className="font-medium">{c.studentName ?? "–"}</span>
              {": "}
              {t("changed", {
                from: label(c.oldStatus),
                to: label(c.newStatus),
              })}
            </p>
            <p className="text-muted-foreground">
              {c.source === CorrectionSource.leave_approval
                ? t("byLeave")
                : c.reason}
              {" · "}
              {f.dateTime(c.changedAt)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
