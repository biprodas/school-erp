import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Expenses } from "~/features/fees/components/expenses"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("expenses") }
}

/** `/app/expenses`: paid expense vouchers. */
export default async function ExpensesPage() {
  const t = await getTranslations("fees.expensesPage")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Expenses />
    </>
  )
}
