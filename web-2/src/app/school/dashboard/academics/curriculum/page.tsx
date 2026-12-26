import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { CurriculumBoard } from "~/features/academics/components/curriculum-board"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("curriculum") }
}

/** `/dashboard/academics/curriculum`: what each class is taught. */
export default async function CurriculumPage() {
  const t = await getTranslations("academics.curriculum")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <CurriculumBoard />
    </>
  )
}
