import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PortalAttendance } from "~/features/portal/components/portal-attendance"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.nav")
  return { title: t("attendance") }
}

/** `/student/attendance`: a month of the selected child's attendance. */
export default function PortalAttendancePage() {
  return <PortalAttendance />
}
