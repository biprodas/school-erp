import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { LedgerBook } from "~/features/fees/components/ledger-book"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("ledger") }
}

/** `/app/ledger`: the cash book and bank book. */
export default async function LedgerPage() {
  const t = await getTranslations("fees.ledgerPage")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <LedgerBook />
    </>
  )
}
