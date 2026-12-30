import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { AddressSettings } from "~/features/settings/components/address-settings"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings.address")
  return { title: t("title") }
}

/** `/app/settings/address`: the school's web address. */
export default async function Page() {
  const t = await getTranslations("settings.address")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <AddressSettings />
    </>
  )
}
