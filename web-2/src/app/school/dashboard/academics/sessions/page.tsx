import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { SessionsList } from "~/features/academics/components/sessions-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("sessions") }
}

/** `/dashboard/academics/sessions`: the school's academic sessions. */
export default async function SessionsPage() {
  const t = await getTranslations("academics.sessions")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <SessionsList />
    </>
  )
}
