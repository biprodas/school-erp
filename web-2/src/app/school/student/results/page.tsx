import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PortalResults } from "~/features/portal/components/portal-results"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.nav")
  return { title: t("results") }
}

/** `/student/results`: the selected child's published results. */
export default function PortalResultsPage() {
  return <PortalResults />
}
