import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { PlatformGate } from "~/features/platform/access/platform-access"
import { PlansView } from "~/features/platform/plans/components/plans-view"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.plans")
  return { title: t("title"), robots: { index: false } }
}

/** `/plans` on the admin host: the plan catalog. */
export default async function PlansPage() {
  const t = await getTranslations("admin.plans")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <PlatformGate permission="plans:read">
        <PlansView />
      </PlatformGate>
    </>
  )
}
