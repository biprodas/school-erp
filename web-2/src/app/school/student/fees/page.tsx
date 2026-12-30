import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PortalFees } from "~/features/portal/components/portal-fees"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.nav")
  return { title: t("fees") }
}

/** `/student/fees`: the selected child's dues, bills and payments. */
export default function PortalFeesPage() {
  return <PortalFees />
}
