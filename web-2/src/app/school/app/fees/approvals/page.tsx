import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Approvals } from "~/features/fees/components/approvals"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("approvals") }
}

/** `/app/fees/approvals`: adjustments and discounts waiting for approval. */
export default async function ApprovalsPage() {
  const t = await getTranslations("fees.approvalsPage")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Approvals />
    </>
  )
}
