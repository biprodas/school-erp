"use client"

import { useTranslations } from "next-intl"

import type { AuditLogEntryDto } from "~/api/generated/model"
import { useComponentLabel } from "~/features/exams/use-component-label"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useRoleLabel } from "~/features/shell/role-label"

import { actionKey } from "./actions"

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g
const IS_UUID = new RegExp(`^${UUID.source}$`)
const DAY = /^\d{4}-\d{2}-\d{2}$/
const MONTH = /^\d{4}-\d{2}$/
const INSTANT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/
const PERMISSION = /^([a-z_]+):([a-z_]+)$/

/** Stored in poisha. */
const MONEY = new Set(["amount", "netTotal"])
/** Years and codes: no thousands separator. */
const PLAIN = new Set(["year", "establishedYear"])

/** `billingDay` → `billing day`, for a field with no name of its own. */
const spaced = (key: string) =>
  key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()

/** Turns an audit row's codes, ids and raw values into words. */
export function useAuditText() {
  const t = useTranslations("audit")
  const tr = useTranslations("roles")
  const role = useRoleLabel()
  const component = useComponentLabel()
  const f = useSchoolFormat()

  const lookup = (group: "actions" | "fields" | "values", key: string) =>
    t.has(`${group}.${key}` as never) ? t(`${group}.${key}` as never) : null

  const action = (name: string) =>
    lookup("actions", actionKey(name)) ?? spaced(name.replace(".", " "))

  /** What was acted on: its name, or the part of the settings. */
  const entity = (entry: AuditLogEntryDto) => {
    if (entry.entityType === "settings" && entry.entityId) {
      return lookup("fields", entry.entityId) ?? spaced(entry.entityId)
    }
    if (!entry.entityName) return null
    return entry.entityType === "role"
      ? role(entry.entityName)
      : entry.entityName
  }

  const actor = (entry: AuditLogEntryDto) =>
    entry.actorName ??
    (entry.actorType === "system"
      ? t("system")
      : entry.actorUserId
        ? t("removedAccount")
        : t("unknownPerson"))

  const named = (id: string, names: Record<string, string>) =>
    names[id] ? role(names[id]) : t("unknownRecord")

  /** A field, or the record it is keyed by (a student, a mark's cell). */
  const field = (key: string, names: Record<string, string>) => {
    const ids = key.match(UUID)
    if (ids) {
      const [first, second] = ids
      return [
        named(first!, names),
        ...(second ? [component(names[second] ?? "")] : []),
      ]
        .filter(Boolean)
        .join(" · ")
    }
    return lookup("fields", key) ?? spaced(key)
  }

  const value = (
    raw: unknown,
    key: string,
    names: Record<string, string>
  ): string => {
    if (raw === null || raw === undefined || raw === "") return t("empty")
    if (typeof raw === "boolean") return raw ? t("yes") : t("no")
    if (typeof raw === "number") {
      if (MONEY.has(key)) return f.money(raw)
      return PLAIN.has(key) ? f.plain(raw) : f.number(raw)
    }
    if (Array.isArray(raw)) {
      return raw.length
        ? raw.map((item) => value(item, key, names)).join(", ")
        : t("empty")
    }
    if (typeof raw === "object") {
      const record = raw as Record<string, unknown>
      if (typeof record.name === "string") return role(record.name)
      return Object.entries(record)
        .map(([k, v]) => `${field(k, names)}: ${value(v, k, names)}`)
        .join(", ")
    }
    const text = String(raw)
    if (IS_UUID.test(text)) return named(text, names)
    if (DAY.test(text)) return f.date(text)
    if (MONTH.test(text)) return f.month(text)
    if (INSTANT.test(text)) return f.dateTime(text)
    if (key === "permissions") {
      const [, resource, act] = PERMISSION.exec(text) ?? []
      if (
        resource &&
        tr.has(`resources.${resource}` as never) &&
        tr.has(`actions.${act}` as never)
      ) {
        return t("permission", {
          resource: tr(`resources.${resource}` as never),
          action: tr(`actions.${act}` as never),
        })
      }
    }
    if (key === "roleName") return role(text)
    // Codes only: what people typed (a name, a reason) stays as it is.
    return /^[a-z][a-z_]*$/.test(text) ? (lookup("values", text) ?? text) : text
  }

  return { action, entity, actor, field, value }
}
