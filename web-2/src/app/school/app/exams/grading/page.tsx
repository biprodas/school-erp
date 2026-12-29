import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { GradingSetup } from "~/features/grading/components/grading-setup"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("grading.setup")
  return { title: t("title") }
}

/** `/app/exams/grading`: grading systems, and the one each class uses. */
export default async function GradingPage() {
  const t = await getTranslations("grading.setup")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <GradingSetup />
    </>
  )
}
