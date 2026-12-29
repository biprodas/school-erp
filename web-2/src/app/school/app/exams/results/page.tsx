import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Results } from "~/features/exams/components/results"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("exams.results")
  return { title: t("title") }
}

/** `/app/exams/results`: a session's results by class, and one of them. */
export default async function ResultsPage() {
  const t = await getTranslations("exams.results")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Results />
    </>
  )
}
