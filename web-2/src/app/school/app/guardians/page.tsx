import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { GuardiansList } from "~/features/guardians/components/guardians-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("guardians") }
}

/** `/app/guardians`: the school's guardians. */
export default async function GuardiansPage() {
  const t = await getTranslations("guardians.list")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <GuardiansList />
    </>
  )
}
