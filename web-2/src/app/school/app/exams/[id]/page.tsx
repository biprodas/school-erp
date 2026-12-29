import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { ExamDetail } from "~/features/exams/components/exam-detail"

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("exams.detail"))("metaTitle") }
}

/** `/app/exams/<id>`: one exam, its subjects by class, and opening it. */
export default async function ExamPage({ params }: Props) {
  return <ExamDetail id={(await params).id} />
}
