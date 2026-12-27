import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { AdmitForm } from "~/features/students/components/admit-form"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("admitStudent") }
}

/** `/app/students/new`: admit a student. */
export default async function AdmitStudentPage() {
  const t = await getTranslations("students.admit")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <AdmitForm />
    </>
  )
}
