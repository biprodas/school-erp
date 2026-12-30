import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { AuditLog } from "~/features/audit/components/audit-log"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("auditLog") }
}

/** `/app/admin/audit-log`: who did what, and when. */
export default async function AuditLogPage() {
  const t = await getTranslations("audit")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <AuditLog />
    </>
  )
}
