import { queryOptions } from "@tanstack/react-query"

import type { SchoolType } from "~/features/onboarding/api"
import { apiFetch } from "~/lib/api/client"
import type { DateFormat, Numerals } from "~/lib/format"

/** `GET /settings/display` (SettingsService.getDisplay), for every member. */
export interface DisplaySettings {
  name: string
  nameBn: string | null
  /** Signed, short-lived URL. */
  logoUrl: string | null
  /** `#rrggbb` or null. */
  colors: { primary: string | null; secondary: string | null }
  locale: {
    language: "bn" | "en"
    dateFormat: DateFormat
    numerals: Numerals
    currency: string
    timeZone: string
    weekStart: string
    weekendDays: string[]
  }
}

export const settingsKeys = {
  all: ["settings", "all"] as const,
  display: ["settings", "display"] as const,
}

/** Kept for 5 minutes: the logo URL is signed and names rarely change. */
export const displaySettingsQuery = () =>
  queryOptions({
    queryKey: settingsKeys.display,
    queryFn: ({ signal }) =>
      apiFetch<DisplaySettings>("/settings/display", { signal }),
    staleTime: 5 * 60_000,
  })

/** The school's name in the viewer's language. */
export const displayName = (settings: DisplaySettings, locale: string) =>
  (locale === "bn" && settings.nameBn) || settings.name

/** The parts of `GET /settings` (`settings:read`) the app uses so far. */
export interface SchoolSettings {
  organization: {
    id: string
    name: string
    slug: string
    type: SchoolType
    eiin: string | null
  }
  profile: {
    nameBn: string | null
    address: {
      line1: string | null
      line2: string | null
      area: string | null
      district: string | null
      postCode: string | null
    }
    phone: string | null
    email: string | null
    establishedYear: number | null
    principalName: string | null
    homePage: HomePageSettings
  }
  /** Billing and due days, grace, reminders (`FeesSettings`). */
  fees: FeeSettings
  /** Signed, short-lived URLs. */
  files?: {
    logoUrl: string | null
    homeHeroImageUrl?: string | null
    homePrincipalPhotoUrl?: string | null
  }
}

/** `profile.homePage`: what the public home page shows (PRD 6.24). */
export interface HomePageSettings {
  enabled: boolean
  tagline: string | null
  taglineBn: string | null
  heroImageFileId: string | null
  about: string | null
  aboutBn: string | null
  principalMessage: string | null
  principalMessageBn: string | null
  principalPhotoFileId: string | null
  facts: { value: string; label: string; labelBn: string | null }[]
  highlights: {
    title: string
    titleBn: string | null
    body: string | null
    bodyBn: string | null
  }[]
  admission: { open: boolean; note: string | null; noteBn: string | null }
  showContact: boolean
  showAddress: boolean
  showNotices: boolean
  noticeLimit: number
}

/** `fees` in the school's settings (PRD 6.10, 6.24). */
export interface FeeSettings {
  /** Day of the month monthly invoices are made (1–28). */
  billingDay: number
  /** Day of the month invoices fall due, unless a structure says (1–28). */
  dueDay: number
  /** Due reminders, this many days after the due date. */
  reminderDays: number[]
  /** Days after the due date before late fines apply. */
  graceDays: number
  /** Hide published results on the portal while fees are due. */
  blockResultsOnDues: boolean
}

/** `PATCH /settings/fees` (`settings:update`): only the fields given. */
export const updateFeeSettings = (body: Partial<FeeSettings>) =>
  apiFetch<unknown>("/settings/fees", { method: "PATCH", body })

/** Limits from `HomePageSettingsDto`. */
export const HOME_PAGE_LIMITS = {
  facts: 4,
  highlights: 6,
  noticeLimit: 50,
} as const

export const schoolSettingsQuery = () =>
  queryOptions({
    queryKey: settingsKeys.all,
    queryFn: ({ signal }) => apiFetch<SchoolSettings>("/settings", { signal }),
  })

export interface ProfilePatch {
  nameBn?: string | null
  address?: Partial<SchoolSettings["profile"]["address"]>
  phone?: string | null
  email?: string | null
  establishedYear?: number | null
  principalName?: string | null
  /** Nested objects merge; `facts` and `highlights` replace the list. */
  homePage?: Partial<HomePageSettings>
}

/** `PATCH /settings/organization`: the school's own fields on `organizations`. */
export const updateOrganizationSettings = (body: {
  name?: string
  type?: SchoolType
  /** Digits only; null clears it. */
  eiin?: string | null
}) => apiFetch<unknown>("/settings/organization", { method: "PATCH", body })

/** PNG, JPEG or WebP, up to 2 MB (`org_logo` on the backend). */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"]
export const LOGO_MAX_BYTES = 2 * 1024 * 1024

/** `POST /settings/files/logo`: replaces the school logo. */
export const uploadLogo = (file: File) => {
  const body = new FormData()
  body.append("file", file)
  return apiFetch<{ fileId: string; url: string }>("/settings/files/logo", {
    method: "POST",
    body,
  })
}

/** `PATCH /settings/profile`: only the fields given; `address` merges. */
export const updateProfileSettings = (body: ProfilePatch) =>
  apiFetch<unknown>("/settings/profile", { method: "PATCH", body })

/** The images of the public home page. */
export type HomeImage = "hero" | "principal"

/** PNG, JPEG or WebP, up to 5 MB (`home_image` on the backend). */
export const HOME_IMAGE_MAX_BYTES = 5 * 1024 * 1024

/** `POST /settings/files/home/:image`: replaces a home page image. */
export const uploadHomeImage = (image: HomeImage, file: File) => {
  const body = new FormData()
  body.append("file", file)
  return apiFetch<{ fileId: string; url: string }>(
    `/settings/files/home/${image}`,
    { method: "POST", body }
  )
}
