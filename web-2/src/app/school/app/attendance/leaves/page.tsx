import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { LeaveRequests } from "~/features/attendance/components/leave-requests"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("leaveRequests") }
}

/** `/app/attendance/leaves`: students' leave requests. */
export default async function LeaveRequestsPage() {
  const t = await getTranslations("attendance.leaves")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <LeaveRequests />
    </>
  )
}
