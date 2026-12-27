import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Promotions } from "~/features/students/components/promotions/promotions"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("promotions") }
}

/** `/app/students/promotions`: classes into the next session. */
export default async function PromotionsPage() {
  const t = await getTranslations("students.promotions")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Promotions />
    </>
  )
}
