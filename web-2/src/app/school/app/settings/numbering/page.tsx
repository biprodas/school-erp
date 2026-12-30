import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { NumberingSettings } from "~/features/settings/components/numbering-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.numbering")
  return { title: t("title") }
}

/** `/app/settings/numbering`: how the school's numbers read. */
export default async function Page() {
  const t = await getTranslations("settings.numbering")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <NumberingSettings />
    </>
  )
}
