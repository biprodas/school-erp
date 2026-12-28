import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { SectionPrints } from "~/features/students/components/section-prints"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("idCards") }
}

/** `/app/students/id-cards`: a section's ID cards and sign-in slips. */
export default async function IdCardsPage() {
  const t = await getTranslations("students.prints")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <SectionPrints />
    </>
  )
}
