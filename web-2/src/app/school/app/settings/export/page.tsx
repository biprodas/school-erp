import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DataExport } from "~/features/data-export/data-export"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dataExport")
  return { title: t("title") }
}

/** `/app/settings/export`: a copy of all the school's data. */
export default async function Page() {
  const t = await getTranslations("dataExport")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DataExport />
    </>
  )
}
