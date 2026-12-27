import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Invoices } from "~/features/fees/components/invoices"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("invoices") }
}

/** `/app/fees/invoices`: invoices, billing a month, an invoice's lines. */
export default async function InvoicesPage() {
  const t = await getTranslations("fees.invoices")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Invoices />
    </>
  )
}
