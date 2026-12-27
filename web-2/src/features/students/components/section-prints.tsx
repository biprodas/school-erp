"use client"

import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { parseAsString, useQueryStates } from "nuqs"
import { useState } from "react"

import { useAcademicYearFindCurrent } from "~/api/generated/tenant-academic-years"
import { certificatePrintIdCards } from "~/api/generated/tenant-certificates"
import { credentialSlipPrint } from "~/api/generated/tenant-users"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { JobProgress } from "~/features/jobs/jobs"
import {
  ClassPicker,
  SectionPicker,
  SessionPicker,
} from "~/features/pickers/pickers"
import { apiErrorMessage } from "~/lib/forms/api-errors"

type Audience = "guardians" | "students" | "all"

/**
 * `/app/students/id-cards`: a section's ID cards, and its printed portal
 * sign-in slips, each made as a PDF in the background. Slips go only to
 * accounts whose owner hasn't chosen a password, and print a new one-time
 * password for each (earlier slips stop working).
 */
export function SectionPrints() {
  const t = useTranslations("students.prints")
  const ta = useTranslations("apiErrors")
  const permissions = usePermissions()
  const current = useAcademicYearFindCurrent({ query: { retry: false } })
  const [where, setWhere] = useQueryStates({
    session: parseAsString,
    class: parseAsString,
    section: parseAsString,
  })
  const session = where.session ?? current.data?.id ?? null
  const sectionId = where.section

  const [cardsJob, setCardsJob] = useState<string | null>(null)
  const [slipsJob, setSlipsJob] = useState<string | null>(null)
  const [audience, setAudience] = useState<Audience>("guardians")
  const [withEmail, setWithEmail] = useState(false)

  const cards = useMutation({
    mutationFn: (id: string) => certificatePrintIdCards(id),
    onSuccess: (job) => setCardsJob(job.id),
  })
  const mayCards = can(permissions, "id_cards:print")
  const guardianSlips = can(permissions, "guardians:update")
  const studentSlips = can(permissions, "students:update")
  const audiences = (["guardians", "students", "all"] as const).filter(
    (a) =>
      (a !== "students" || studentSlips) &&
      (a !== "guardians" || guardianSlips) &&
      (a !== "all" || (guardianSlips && studentSlips))
  )
  const chosen = audiences.includes(audience) ? audience : audiences[0]

  const slips = useMutation({
    mutationFn: (id: string) =>
      credentialSlipPrint(id, {
        audience: chosen,
        includeEmailAccounts: withEmail,
      }),
    onSuccess: (job) => setSlipsJob(job.id),
  })

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <SessionPicker
          className="w-full sm:w-44"
          label={t("session")}
          value={session}
          onChange={(id) => void setWhere({ session: id, section: null })}
        />
        <ClassPicker
          className="w-full sm:w-44"
          label={t("class")}
          value={where.class}
          onChange={(id) => void setWhere({ class: id, section: null })}
        />
        <SectionPicker
          className="w-full sm:w-44"
          label={t("section")}
          academicYearId={session}
          classId={where.class}
          value={sectionId}
          onChange={(id) => {
            setCardsJob(null)
            setSlipsJob(null)
            void setWhere({ section: id })
          }}
        />
      </div>
      {!sectionId && (
        <p className="text-sm text-muted-foreground">{t("chooseSection")}</p>
      )}

      {mayCards && (
        <section
          aria-labelledby="prints-cards"
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <h2 id="prints-cards" className="font-medium">
            {t("cardsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("cardsHint")}</p>
          <Button
            className="self-start"
            disabled={!sectionId || cards.isPending}
            onClick={() => sectionId && cards.mutate(sectionId)}
          >
            {t("printCards")}
          </Button>
          {cards.error && (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(cards.error))}
            </p>
          )}
          {cardsJob && (
            <JobProgress jobId={cardsJob} label={t("makingCards")} />
          )}
        </section>
      )}

      {audiences.length > 0 && (
        <section
          aria-labelledby="prints-slips"
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <h2 id="prints-slips" className="font-medium">
            {t("slipsTitle")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("slipsHint")}</p>
          <div className="flex flex-col gap-1.5 sm:w-64">
            <Label htmlFor="prints-audience">{t("audience")}</Label>
            <NativeSelect
              id="prints-audience"
              value={chosen}
              onChange={(e) => setAudience(e.target.value as Audience)}
            >
              {audiences.map((a) => (
                <NativeSelectOption key={a} value={a}>
                  {t(`audiences.${a}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Label className="flex items-start gap-2 text-sm font-normal">
            <Checkbox
              checked={withEmail}
              onCheckedChange={(checked) => setWithEmail(checked === true)}
              className="mt-0.5"
            />
            <span>{t("includeEmail")}</span>
          </Label>
          <Button
            className="self-start"
            variant="outline"
            disabled={!sectionId || slips.isPending}
            onClick={() => sectionId && slips.mutate(sectionId)}
          >
            {t("printSlips")}
          </Button>
          {slips.error && (
            <p role="alert" className="text-sm text-destructive">
              {ta(apiErrorMessage(slips.error))}
            </p>
          )}
          {slipsJob && (
            <JobProgress jobId={slipsJob} label={t("makingSlips")} />
          )}
        </section>
      )}
    </div>
  )
}
