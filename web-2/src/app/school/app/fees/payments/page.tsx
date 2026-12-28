import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Payments } from "~/features/fees/components/payments"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("payments") }
}

/** `/app/fees/payments`: payments and their receipts. */
export default async function PaymentsPage() {
  const t = await getTranslations("fees.paymentsPage")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Payments />
    </>
  )
}
