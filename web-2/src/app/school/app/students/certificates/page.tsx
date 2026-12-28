import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { Certificates } from "~/features/students/components/certificates"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("certificates") }
}

/** `/app/students/certificates`: certificates issued to students. */
export default async function CertificatesPage() {
  const t = await getTranslations("students.certificates")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <Certificates />
    </>
  )
}
