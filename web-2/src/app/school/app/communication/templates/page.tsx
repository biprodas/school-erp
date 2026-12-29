import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { MessageTemplates } from "~/features/communication/components/message-templates"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("notificationTemplates") }
}

/** `/app/communication/templates`: the wording of notifications. */
export default async function MessageTemplatesPage() {
  const t = await getTranslations("communication.templates")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <MessageTemplates />
    </>
  )
}
