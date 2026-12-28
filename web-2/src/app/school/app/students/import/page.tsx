import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { StudentImport } from "~/features/students/components/import/student-import"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("importStudents") }
}

/** `/app/students/import`: students from the Excel template. */
export default async function StudentImportPage() {
  const t = await getTranslations("students.import")

  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <StudentImport />
    </>
  )
}
