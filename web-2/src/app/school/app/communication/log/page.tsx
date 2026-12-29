import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DeliveryLog } from "~/features/communication/components/delivery-log"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("communicationLog") }
}

/** `/app/communication/log`: what was sent to whom, and its status. */
export default async function DeliveryLogPage() {
  const t = await getTranslations("communication.log")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DeliveryLog />
    </>
  )
}
