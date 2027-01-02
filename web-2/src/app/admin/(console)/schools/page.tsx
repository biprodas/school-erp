import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { PlatformGate } from "~/features/platform/access/platform-access"
import { SchoolsList } from "~/features/platform/organizations/components/schools-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.schools")
  return { title: t("title"), robots: { index: false } }
}

/** `/schools` on the admin host: every school with its plan and trial. */
export default async function SchoolsPage() {
  const t = await getTranslations("admin.schools")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <PlatformGate permission="organizations:read">
        <SchoolsList />
      </PlatformGate>
    </>
  )
}
