import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { SessionDetail } from "~/features/academics/components/session-detail"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("academics.terms")
  return { title: t("metaTitle") }
}

/** `/dashboard/academics/sessions/<id>`: a session and its terms. */
export default async function SessionPage({ params }: Props) {
  const { id } = await params
  return <SessionDetail id={id} />
}
