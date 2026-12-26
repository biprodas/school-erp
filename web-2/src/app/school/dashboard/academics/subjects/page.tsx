import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { SubjectsList } from "~/features/academics/components/subjects-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("subjects") }
}

/** `/dashboard/academics/subjects`: the school's subjects. */
export default async function SubjectsPage() {
  const t = await getTranslations("academics.subjects")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <SubjectsList />
    </>
  )
}
