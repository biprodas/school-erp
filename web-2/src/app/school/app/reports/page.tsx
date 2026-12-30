import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ReportsHub } from "~/features/reports/reports-hub"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports")
  return { title: t("title") }
}

/** `/app/reports`: the standard reports, linked. */
export default async function Page() {
  const t = await getTranslations("reports")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ReportsHub />
    </>
  )
}
