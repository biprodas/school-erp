import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { AttendanceSettings } from "~/features/settings/components/attendance-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.attendance")
  return { title: t("title") }
}

/** `/app/settings/attendance`: how attendance is taken and locked. */
export default async function Page() {
  const t = await getTranslations("settings.attendance")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <AttendanceSettings />
    </>
  )
}
