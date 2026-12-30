import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ResultsSettings } from "~/features/settings/components/results-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.results")
  return { title: t("title") }
}

/** `/app/settings/results`: approval, positions and report cards. */
export default async function Page() {
  const t = await getTranslations("settings.results")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ResultsSettings />
    </>
  )
}
