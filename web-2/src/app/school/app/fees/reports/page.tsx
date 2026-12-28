import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { FeeReports } from "~/features/fees/components/fee-reports"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("feeReports") }
}

/** `/app/fees/reports`: dues with aging, collection vs demand, daily collection, head-wise collection, discounts. */
export default async function FeeReportsPage() {
  const t = await getTranslations("fees.reportsPage")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <FeeReports />
    </>
  )
}
