import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { TeachersBoard } from "~/features/academics/components/teachers-board"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("teacherAssignments") }
}

/** `/dashboard/academics/teachers`: class and subject teachers. */
export default async function TeachersPage() {
  const t = await getTranslations("academics.teachers")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <TeachersBoard />
    </>
  )
}
