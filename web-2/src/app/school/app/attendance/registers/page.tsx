import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Registers } from "~/features/attendance/components/registers"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("registers") }
}

/** `/app/attendance/registers`: attendance reports and the register PDF. */
export default async function RegistersPage() {
  const t = await getTranslations("attendance.registers")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Registers />
    </>
  )
}
