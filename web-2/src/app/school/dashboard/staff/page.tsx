import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { StaffList } from "~/features/staff/components/staff-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("staffDirectory") }
}

/** `/dashboard/staff`: the staff directory. */
export default async function StaffPage() {
  const t = await getTranslations("staff.directory")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <StaffList />
    </>
  )
}
