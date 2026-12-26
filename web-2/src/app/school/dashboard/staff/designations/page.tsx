import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DesignationsList } from "~/features/staff/components/designations-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("designations") }
}

/** `/dashboard/staff/designations`: designations and their default roles. */
export default async function DesignationsPage() {
  const t = await getTranslations("staff.designations")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DesignationsList />
    </>
  )
}
