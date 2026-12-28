import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Collect } from "~/features/fees/components/collect"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("collectFees") }
}

/** `/app/fees/collect`: the fee counter. */
export default async function CollectPage() {
  const t = await getTranslations("fees.collect")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Collect />
    </>
  )
}
