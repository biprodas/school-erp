import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Holidays } from "~/features/attendance/components/holidays"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("holidays") }
}

/** `/app/attendance/holidays`: the school's holiday calendar. */
export default async function HolidaysPage() {
  const t = await getTranslations("attendance.holidays")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Holidays />
    </>
  )
}
