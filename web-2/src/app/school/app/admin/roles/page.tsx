import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { RolesList } from "~/features/roles/components/roles-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("roles") }
}

/** `/app/admin/roles`: what each kind of user may do. */
export default async function RolesPage() {
  const t = await getTranslations("roles")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <RolesList />
    </>
  )
}
