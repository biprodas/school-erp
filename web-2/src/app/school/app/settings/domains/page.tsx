import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DomainsBoard } from "~/features/domains/components/domains-board"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("domains")
  return { title: t("title") }
}

/** `/app/settings/domains`: the school's own domains for the app. */
export default async function Page() {
  const t = await getTranslations("domains")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DomainsBoard />
    </>
  )
}
