import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ProfileSettings } from "~/features/settings/components/profile-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.profile")
  return { title: t("title") }
}

/** `/app/settings/profile`: the school's details, looks and letterhead. */
export default async function Page() {
  const t = await getTranslations("settings.profile")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ProfileSettings />
    </>
  )
}
