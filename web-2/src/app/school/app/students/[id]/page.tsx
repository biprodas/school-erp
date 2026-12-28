import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { StudentProfile } from "~/features/students/components/profile/student-profile"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("students.profile")
  return { title: t("metaTitle") }
}

/** `/app/students/<id>`: a student's profile. */
export default async function StudentProfilePage({ params }: Props) {
  const { id } = await params
  return <StudentProfile id={id} />
}
