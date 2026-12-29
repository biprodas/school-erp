import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ReportCards } from "~/features/exams/components/report-cards"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("exams.cards")
  return { title: t("title") }
}

/** `/app/exams/report-cards`: a result's report cards, section by section. */
export default async function ReportCardsPage() {
  const t = await getTranslations("exams.cards")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ReportCards />
    </>
  )
}
