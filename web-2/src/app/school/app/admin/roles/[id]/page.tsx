import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { RoleDetail } from "~/features/roles/components/role-detail"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("roles")
  return { title: t("metaTitle") }
}

/** `/app/admin/roles/<id>`: a role's permissions. */
export default async function RolePage({ params }: Props) {
  const { id } = await params
  return <RoleDetail key={id} id={id} />
}
