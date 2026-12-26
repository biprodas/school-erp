import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DepartmentsList } from "~/features/staff/components/departments-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("departments") }
}

/** `/dashboard/staff/departments`: the school's departments. */
export default async function DepartmentsPage() {
  const t = await getTranslations("staff.departments")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DepartmentsList />
    </>
  )
}
