import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { PlatformGate } from "~/features/platform/access/platform-access"
import { PlatformAuditLogView } from "~/features/platform/audit-logs/components/platform-audit-log"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.audit")
  return { title: t("title"), robots: { index: false } }
}

/** `/audit-log` on the admin host: what platform staff did. */
export default async function PlatformAuditLogPage() {
  const t = await getTranslations("admin.audit")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <PlatformGate permission="audit:read">
        <PlatformAuditLogView />
      </PlatformGate>
    </>
  )
}
