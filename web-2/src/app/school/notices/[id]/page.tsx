import { redirect } from "next/navigation"

import { notificationLink } from "~/features/notifications/notification-link"
import { getSession } from "~/lib/auth"
import { homeFor, isPortalUser } from "~/lib/auth/home"

/**
 * `/notices/<id>`: the address in notification emails, the same for staff
 * and families. Staff go to the notice in their app, guardians and
 * students to their home, which lists it (their notices page is F7).
 */
export default async function NoticeLinkPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const path = `/notices/${(await params).id}`
  const session = await getSession()
  if (!session) redirect(`/login?next=${encodeURIComponent(path)}`)
  if (isPortalUser(session.user))
    redirect(notificationLink(path, "portal") ?? "/student")
  redirect(notificationLink(path, "staff") ?? homeFor(session))
}
