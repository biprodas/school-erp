import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { LocaleSettings } from "~/features/settings/components/locale-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.locale")
  return { title: t("title") }
}

/** `/app/settings/locale`: language, dates, digits and the week. */
export default async function Page() {
  const t = await getTranslations("settings.locale")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <LocaleSettings />
    </>
  )
}
