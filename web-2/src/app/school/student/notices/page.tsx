import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PortalNotices } from "~/features/portal/components/portal-notices"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.nav")
  return { title: t("notices") }
}

/** `/student/notices`: what the school announced to the family. */
export default function PortalNoticesPage() {
  return <PortalNotices />
}
