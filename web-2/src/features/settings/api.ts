import { queryOptions } from "@tanstack/react-query"

import type {
  DisplaySettingsDto,
  FeesSettingsDto,
  SchoolSettingsDto,
  SettingsHomePageDto,
  UpdateOrganizationSettingsDto,
  UpdateProfileSettingsDto,
} from "~/api/generated/model"
import { apiFetch } from "~/lib/api/client"

/** `GET /settings/display`, for every member. */
export type DisplaySettings = DisplaySettingsDto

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

/** `GET /settings` (`settings:read`): every section, defaults filled in. */
export type SchoolSettings = SchoolSettingsDto

/** `profile.homePage`: what the public home page shows (PRD 6.24). */
export type HomePageSettings = SettingsHomePageDto

/** `fees` in the school's settings (PRD 6.10, 6.24). */
export type FeeSettings = FeesSettingsDto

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

/** Nested objects merge; `facts` and `highlights` replace the list. */
export type ProfilePatch = UpdateProfileSettingsDto

/** `PATCH /settings/organization`: the school's own fields on `organizations`. */
export const updateOrganizationSettings = (
  body: UpdateOrganizationSettingsDto
) => apiFetch<unknown>("/settings/organization", { method: "PATCH", body })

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
