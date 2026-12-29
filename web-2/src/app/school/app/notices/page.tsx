import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Notices } from "~/features/notices/components/notices"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("notices") }
}

/** `/app/notices`: the notice board and the notices sent. */
export default async function NoticesPage() {
  const t = await getTranslations("notices")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Notices />
    </>
  )
}
