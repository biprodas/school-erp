import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { StaffProfile } from "~/features/staff/components/staff-profile"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("staff.profile")
  return { title: t("metaTitle") }
}

/** `/dashboard/staff/<id>`: a staff member's profile. */
export default async function StaffProfilePage({ params }: Props) {
  const { id } = await params
  return <StaffProfile id={id} />
}
