import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { MarkEntry } from "~/features/exams/components/mark-entry"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("exams.marks")
  return { title: t("title") }
}

/** `/app/exams/marks`: an exam's mark sheets, and one sheet's grid. */
export default async function MarksPage() {
  const t = await getTranslations("exams.marks")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <MarkEntry />
    </>
  )
}
