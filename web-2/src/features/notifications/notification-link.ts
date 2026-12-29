import { safeNext } from "~/lib/security/safe-next"

/** Whose app the link opens in: the staff app or the family portal. */
export type NotificationArea = "staff" | "portal"

const under = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}?`)

/**
 * Where a notification's link opens, or null when it has none here. A
 * notice's link (`/notices/<id>`) is the same for staff and families, so
 * it is turned into the area's own page. Staff who are also guardians get
 * their children's notifications in the staff app, so portal pages open
 * from there; the staff app never opens from the portal.
 */
export function notificationLink(
  link: string | null,
  area: NotificationArea
): string | null {
  const path = safeNext(link, "")
  const notice = /^\/notices\/([\w-]+)$/.exec(path)
  if (notice) {
    // The portal's home lists the notices until it has a notices page (F7).
    return area === "staff" ? `/app/notices?notice=${notice[1]}` : "/student"
  }
  if (under(path, "/student")) return path
  return area === "staff" && under(path, "/app") ? path : null
}
