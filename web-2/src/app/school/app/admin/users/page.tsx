import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { MembersList } from "~/features/members/components/members-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("users") }
}

/** `/app/admin/users`: who can sign in to the school, and as what. */
export default async function UsersPage() {
  const t = await getTranslations("members")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <MembersList />
    </>
  )
}
