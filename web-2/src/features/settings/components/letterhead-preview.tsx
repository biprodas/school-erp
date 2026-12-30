"use client"

import { useTranslations } from "next-intl"

import { SchoolLogo } from "~/components/common/school-logo"

import type { ProfileForm } from "../profile-form"

const join = (parts: string[], separator: string) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(separator)

/**
 * The top and bottom of a printed page as the form stands, laid out as
 * the backend's `letterhead` partial prints it (`letterheadOf`).
 */
export function LetterheadPreview({
  values: v,
  logoUrl,
}: {
  values: ProfileForm
  logoUrl: string | null
}) {
  const t = useTranslations("settings.profile")
  const address = join(
    [v.line1, v.line2, v.area, join([v.district, v.postCode], " ")],
    ", "
  )
  const contact = join([v.phone, v.email, v.website], " · ")
  return (
    <div
      role="region"
      aria-label={t("previewLabel")}
      className="flex flex-col items-center gap-0.5 rounded-sm border bg-card px-4 pt-6 pb-3 text-center text-xs wrap-anywhere shadow-sm"
    >
      {v.showLogo && logoUrl && (
        <SchoolLogo
          name={v.name || "?"}
          logoUrl={logoUrl}
          alt=""
          className="mb-1 size-14"
        />
      )}
      <span className="text-lg leading-tight font-bold text-balance">
        {v.name}
      </span>
      {v.nameBn.trim() && (
        <span lang="bn" className="font-bangla text-base">
          {v.nameBn}
        </span>
      )}
      {v.tagline.trim() && <i>{v.tagline}</i>}
      {v.showAddress && address && <span>{address}</span>}
      {v.showContact && contact && <span>{contact}</span>}
      {v.showEiin && v.eiin.trim() && (
        <span>{t("eiinLine", { eiin: v.eiin })}</span>
      )}
      <div aria-hidden className="my-6 flex w-full flex-col gap-2 opacity-60">
        <span className="h-1.5 w-1/3 rounded-full bg-muted" />
        <span className="h-1.5 w-full rounded-full bg-muted" />
        <span className="h-1.5 w-5/6 rounded-full bg-muted" />
      </div>
      {v.footerText.trim() && (
        <span className="w-full border-t pt-2 text-muted-foreground">
          {v.footerText}
        </span>
      )}
    </div>
  )
}
