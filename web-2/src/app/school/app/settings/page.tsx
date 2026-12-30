import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { SettingsOverview } from "~/features/settings/components/settings-overview"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings")
  return { title: t("title") }
}

/** `/app/settings`: every settings page. */
export default async function Page() {
  const t = await getTranslations("settings")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <SettingsOverview />
    </>
  )
}
