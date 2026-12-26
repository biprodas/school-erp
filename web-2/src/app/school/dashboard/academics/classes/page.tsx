import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ClassesBoard } from "~/features/academics/components/classes-board"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("classes") }
}

/** `/dashboard/academics/classes`: classes and their sections. */
export default async function ClassesPage() {
  const t = await getTranslations("academics.classes")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ClassesBoard />
    </>
  )
}
