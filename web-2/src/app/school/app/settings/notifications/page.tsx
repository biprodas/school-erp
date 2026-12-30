import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { NotificationSettings } from "~/features/settings/components/notification-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.notifications")
  return { title: t("title") }
}

/** `/app/settings/notifications`: what is sent, and how. */
export default async function Page() {
  const t = await getTranslations("settings.notifications")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <NotificationSettings />
    </>
  )
}
