import { z } from "zod/mini"

import { OrganizationSettingsDtoType } from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"

import type { ProfilePatch, SchoolSettings } from "./api"

const message = (key: FieldMessage) => ({ error: key })

const text = (max: number) =>
  z.string().check(z.trim(), z.maxLength(max, message("tooLong")))
/** A text that is empty or matches `pattern`. */
const matching = (max: number, pattern: RegExp, key: FieldMessage) =>
  z.string().check(
    z.trim(),
    z.maxLength(max, message("tooLong")),
    z.refine((v) => !v || pattern.test(v), message(key))
  )

/** `ideal.edu.bd` → `https://ideal.edu.bd`; empty stays empty. */
const withProtocol = (value: string) =>
  !value || /^https?:\/\//i.test(value) ? value : `https://${value}`

/** The school's profile (`UpdateOrganizationSettingsDto`, `UpdateProfileSettingsDto`). */
export const profileSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(3, message("schoolNameTooShort")),
      z.maxLength(100, message("schoolNameTooLong"))
    ),
  nameBn: text(150),
  type: z.enum(OrganizationSettingsDtoType),
  eiin: matching(10, /^\d{4,10}$/, "eiinInvalid"),
  establishedYear: z.string().check(
    z.trim(),
    z.refine(
      (v) => !v || (/^\d{4}$/.test(v) && +v >= 1800 && +v <= 2100),
      message("yearInvalid")
    )
  ),
  line1: text(200),
  line2: text(200),
  area: text(100),
  district: text(100),
  postCode: text(12),
  phone: text(32),
  email: matching(254, /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "emailInvalid"),
  website: matching(
    247,
    /^(?:https?:\/\/)?[^\s/.]+(?:\.[^\s/.]+)+(?:\/\S*)?$/i,
    "websiteInvalid"
  ),
  principalName: text(100),
  examControllerName: text(100),
  color: matching(7, /^#[0-9a-f]{6}$/i, "colorInvalid"),
  tagline: text(200),
  footerText: text(300),
  showLogo: z.boolean(),
  showAddress: z.boolean(),
  showContact: z.boolean(),
  showEiin: z.boolean(),
})
export type ProfileForm = z.input<typeof profileSchema>

export function profileValues({
  organization: o,
  profile: p,
}: SchoolSettings): ProfileForm {
  const { address: a, letterhead: l } = p
  return {
    name: o.name,
    nameBn: p.nameBn ?? "",
    type: o.type,
    eiin: o.eiin ?? "",
    establishedYear: p.establishedYear ? String(p.establishedYear) : "",
    line1: a.line1 ?? "",
    line2: a.line2 ?? "",
    area: a.area ?? "",
    district: a.district ?? "",
    postCode: a.postCode ?? "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    website: p.website ?? "",
    principalName: p.principalName ?? "",
    examControllerName: p.examControllerName ?? "",
    color: p.colors.primary ?? "",
    tagline: l.tagline ?? "",
    footerText: l.footerText ?? "",
    showLogo: l.showLogo,
    showAddress: l.showAddress,
    showContact: l.showContact,
    showEiin: l.showEiin,
  }
}

const ORGANIZATION = ["name", "type", "eiin"] as const
const ADDRESS = ["line1", "line2", "area", "district", "postCode"] as const
const LETTERHEAD = [
  "tagline",
  "footerText",
  "showLogo",
  "showAddress",
  "showContact",
  "showEiin",
] as const
const PROFILE = [
  "nameBn",
  "phone",
  "email",
  "principalName",
  "examControllerName",
] as const

/**
 * What changed, for the two places it is kept: the organization and the
 * profile section. Null where nothing did, so nothing is saved (or
 * written to the audit log) for it. An emptied text clears the field.
 */
export function profileChanges(before: ProfileForm, after: ProfileForm) {
  const pick = (keys: readonly (keyof ProfileForm)[]) =>
    Object.fromEntries(
      keys
        .filter((key) => after[key] !== before[key])
        .map((key) => [key, after[key] === "" ? null : after[key]])
    )
  const some = <T extends object>(patch: T) =>
    Object.keys(patch).length ? patch : null

  const profile: ProfilePatch = pick(PROFILE)
  const address = some(pick(ADDRESS))
  const letterhead = some(pick(LETTERHEAD))
  if (address) profile.address = address
  if (letterhead) profile.letterhead = letterhead
  if (after.color !== before.color) {
    profile.colors = { primary: after.color || null }
  }
  if (after.website !== before.website) {
    profile.website = withProtocol(after.website) || null
  }
  if (after.establishedYear !== before.establishedYear) {
    profile.establishedYear = Number(after.establishedYear) || null
  }
  return { organization: some(pick(ORGANIZATION)), profile: some(profile) }
}
