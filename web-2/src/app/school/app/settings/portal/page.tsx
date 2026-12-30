import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { PortalSettings } from "~/features/settings/components/portal-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.portal")
  return { title: t("title") }
}

/** `/app/settings/portal`: which students sign in. */
export default async function Page() {
  const t = await getTranslations("settings.portal")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <PortalSettings />
    </>
  )
}
