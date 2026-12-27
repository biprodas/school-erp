import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { GuardianDetail } from "~/features/guardians/components/guardian-detail"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("guardians.detail")
  return { title: t("metaTitle") }
}

/** `/app/guardians/<id>`: a guardian and their children. */
export default async function GuardianPage({ params }: Props) {
  const { id } = await params
  return <GuardianDetail id={id} />
}
