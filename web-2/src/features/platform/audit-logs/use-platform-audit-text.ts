"use client"

import { useTranslations } from "next-intl"

import type { PlatformAuditLogEntryDto } from "~/api/generated/model"

import { useConsoleFormat } from "../use-console-format"
import { actionKey } from "./actions"

const IS_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const INSTANT = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/
/** Stored in poisha. */
const MONEY = new Set(["pricePerStudent", "minFee"])
/** Limits: nothing set means no limit. */
const LIMITS = new Set(["students", "storageMb", "users", "admins"])

/** `billingDay` → `billing day`, for a field with no name of its own. */
const spaced = (key: string) =>
  key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .toLowerCase()

/**
 * Turns a platform audit row into words: the console's own first
 * (`admin.audit`), then the ones it shares with a school's log (`audit`).
 */
export function usePlatformAuditText() {
  const own = useTranslations("admin.audit")
  const shared = useTranslations("audit")
  const tAdmin = useTranslations("admin")
  const f = useConsoleFormat()

  const lookup = (group: "actions" | "fields" | "values", key: string) => {
    const path = `${group}.${key}` as never
    if (own.has(path)) return own(path)
    return shared.has(path) ? shared(path) : null
  }

  const action = (name: string) =>
    lookup("actions", actionKey(name)) ?? spaced(name.replace(".", " "))

  const actor = (entry: PlatformAuditLogEntryDto) =>
    entry.actorName ??
    (entry.actorType === "system"
      ? shared("system")
      : entry.actorUserId
        ? shared("removedAccount")
        : shared("unknownPerson"))

  const field = (key: string) => lookup("fields", key) ?? spaced(key)

  const value = (
    raw: unknown,
    key: string,
    names: Record<string, string>
  ): string => {
    if (raw === null && LIMITS.has(key)) return tAdmin("limits.unlimited")
    if (raw === null || raw === undefined || raw === "") return shared("empty")
    if (typeof raw === "boolean") return raw ? shared("yes") : shared("no")
    if (typeof raw === "number") {
      return MONEY.has(key) ? f.money(raw) : f.number(raw)
    }
    if (Array.isArray(raw)) {
      return raw.length
        ? raw.map((item) => value(item, key, names)).join(", ")
        : shared("empty")
    }
    if (typeof raw === "object") {
      return Object.entries(raw)
        .map(([k, v]) => `${field(k)}: ${value(v, k, names)}`)
        .join(", ")
    }
    const text = String(raw)
    if (IS_UUID.test(text)) return names[text] ?? shared("unknownRecord")
    if (INSTANT.test(text)) return f.dateTime(text)
    if (key === "modules" || key === "addOnModules") {
      const label = `modules.${text}` as never
      return tAdmin.has(label) ? tAdmin(label) : text
    }
    // Codes only: what people typed (a name) stays as it is.
    return /^[a-z][a-z_]*$/.test(text) && key !== "slug"
      ? (lookup("values", text) ?? text)
      : text
  }

  return { action, actor, field, value }
}
