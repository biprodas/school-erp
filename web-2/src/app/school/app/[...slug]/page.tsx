import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"

import { ComingSoon } from "~/features/shell/components/coming-soon"
import { pageLabel } from "~/features/shell/nav/nav"

type Props = { params: Promise<{ slug: string[] }> }

async function labelOf(params: Props["params"]) {
  const { slug } = await params
  return pageLabel(`/app/${slug.join("/")}`)
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const label = await labelOf(params)
  if (!label) return {}
  const t = await getTranslations("nav.labels")
  return { title: t(label) }
}

/**
 * Sidebar links whose screen isn't built yet: a "Coming soon" page titled
 * from the nav label, so no menu ends on a 404. Paths that aren't in the
 * sidebar are 404s.
 */
export default async function ComingSoonPage({ params }: Props) {
  const label = await labelOf(params)
  if (!label) notFound()
  return <ComingSoon label={label} />
}
