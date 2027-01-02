import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { PlatformGate } from "~/features/platform/access/platform-access"
import { PlatformUsersList } from "~/features/platform/users/components/users-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users")
  return { title: t("title"), robots: { index: false } }
}

/** `/users` on the admin host: the platform team and every account. */
export default async function PlatformUsersPage() {
  const t = await getTranslations("admin.users")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <PlatformGate permission="platform_users:read">
        <PlatformUsersList />
      </PlatformGate>
    </>
  )
}
