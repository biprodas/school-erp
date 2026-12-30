import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PortalLeave } from "~/features/portal/components/portal-leave"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.leave")
  return { title: t("title") }
}

/**
 * `/student/attendance/leave`: the selected child's leave requests. Under
 * Attendance, so the bottom bar keeps its five sections.
 */
export default function PortalLeavePage() {
  return <PortalLeave />
}
