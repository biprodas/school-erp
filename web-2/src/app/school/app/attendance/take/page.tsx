import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { TakeAttendance } from "~/features/attendance/components/take-attendance"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("takeAttendance") }
}

/** `/app/attendance/take`: today's registers, one section at a time. */
export default async function TakeAttendancePage() {
  const t = await getTranslations("attendance.take")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <TakeAttendance />
    </>
  )
}
