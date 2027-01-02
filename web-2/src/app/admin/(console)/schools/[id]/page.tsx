import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PlatformGate } from "~/features/platform/access/platform-access"
import { SchoolDetail } from "~/features/platform/organizations/components/school-detail"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.schools")
  return { title: t("school"), robots: { index: false } }
}

/** `/schools/<id>` on the admin host: one school's plan, limits and owner. */
export default async function SchoolPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <PlatformGate permission="organizations:read">
      <SchoolDetail id={id} />
    </PlatformGate>
  )
}
