import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { ShiftsRoomsBoard } from "~/features/academics/components/shifts-rooms-board"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("shiftsRooms") }
}

/** `/dashboard/academics/shifts-rooms`: shifts, rooms and periods. */
export default async function ShiftsRoomsPage() {
  const t = await getTranslations("academics.places")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ShiftsRoomsBoard />
    </>
  )
}
