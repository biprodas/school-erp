import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ExamsList } from "~/features/exams/components/exams-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("examList") }
}

/** `/app/exams`: a session's exams, and the exam types. */
export default async function ExamsPage() {
  const t = await getTranslations("exams.list")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ExamsList />
    </>
  )
}
