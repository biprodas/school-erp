import { z } from "zod/mini"

import type { FieldMessage } from "~/lib/forms/form-state"
import { fromLocalInput, toLocalInput } from "~/lib/format"

const message = (key: FieldMessage) => ({ error: key })

const text = (max: number) =>
  z
    .string()
    .check(
      z.trim(),
      z.minLength(1, message("required")),
      z.maxLength(max, message("tooLong"))
    )

/** The API's limit per notice. */
export const MAX_ATTACHMENTS = 10

/** In the order the form offers them. */
export const AUDIENCE_TYPES = [
  "all",
  "guardians",
  "students",
  "staff",
  "class",
  "section",
  "group",
  "role",
  "users",
] as const
export type AudienceType = (typeof AUDIENCE_TYPES)[number]

/** Audiences that name the classes, roles, people… they mean. */
export const needsIds = (type: AudienceType) =>
  ["class", "section", "group", "role", "users"].includes(type)

/**
 * A notice (`CreateNoticeDto`). Times are typed in the school's time zone;
 * `until` is the last day it shows, which the API keeps as the moment
 * after it (`expiryOf`).
 */
export const noticeSchema = (timeZone: string) =>
  z
    .object({
      title: text(200),
      body: text(20_000),
      type: z.enum(AUDIENCE_TYPES, message("required")),
      ids: z.array(z.string()),
      when: z.enum(["now", "later"]),
      publishAt: z.string(),
      until: z.string(),
      pinned: z.boolean(),
      isPublic: z.boolean(),
      attachments: z.array(z.object({ fileId: z.string(), name: z.string() })),
    })
    .check(
      z.refine((n) => !needsIds(n.type) || n.ids.length > 0, {
        ...message("chooseOne"),
        path: ["ids"],
      }),
      z.refine((n) => n.when === "now" || n.publishAt !== "", {
        ...message("required"),
        path: ["publishAt"],
      }),
      z.refine(
        (n) =>
          n.when === "now" ||
          n.publishAt === "" ||
          n.publishAt > toLocalInput(new Date(), timeZone),
        { ...message("futureTime"), path: ["publishAt"] }
      ),
      z.refine(
        (n) =>
          n.until === "" ||
          n.when === "now" ||
          n.publishAt === "" ||
          n.until >= n.publishAt.slice(0, 10),
        { ...message("endBeforeStart"), path: ["until"] }
      )
    )
export type NoticeForm = z.infer<ReturnType<typeof noticeSchema>>

/** The last day a notice shows → when it expires (that day's end). */
export function expiryOf(until: string, timeZone: string): string {
  const next = new Date(`${until}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return fromLocalInput(`${next.toISOString().slice(0, 10)}T00:00`, timeZone)
}

/** When a notice expires → the last day it shows. */
export const lastDayOf = (expiresAt: string, timeZone: string) =>
  toLocalInput(new Date(Date.parse(expiresAt) - 1), timeZone).slice(0, 10)
