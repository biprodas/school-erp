import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { FeeSetup } from "~/features/fees/components/fee-setup"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("feeSetup") }
}

/** `/app/fees/setup`: fee heads, class fees, discounts, fines, billing days. */
export default async function FeeSetupPage() {
  const t = await getTranslations("fees.setup")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <FeeSetup />
    </>
  )
}
