import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { SecuritySettings } from "~/features/settings/components/security-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.security")
  return { title: t("title") }
}

/** `/app/settings/security`: when unused sign-ins end. */
export default async function Page() {
  const t = await getTranslations("settings.security")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <SecuritySettings />
    </>
  )
}
