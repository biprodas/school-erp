"use client"

import { useMutation } from "@tanstack/react-query"
import { PrinterIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { receiptPdf } from "~/api/generated/tenant-fees"
import { FormField } from "~/components/forms/form-field"
import { Button } from "~/components/ui/button"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { JobProgress } from "~/features/jobs/jobs"
import { apiErrorMessage } from "~/lib/forms/api-errors"

export const CHANNELS = ["cash", "cheque", "card", "bank_slip"] as const
const PAPERS = ["80mm", "A4"] as const
type Paper = (typeof PAPERS)[number]

/**
 * Prints a receipt: pick the paper (the counter's 80 mm printer or A4),
 * then the PDF is made as a job and offered for download. A cancelled
 * receipt prints marked as cancelled.
 */
export function ReceiptPrint({ receiptId }: { receiptId: string }) {
  const t = useTranslations("fees.receipt")
  const ta = useTranslations("apiErrors")
  const [paper, setPaper] = useState<Paper>("80mm")
  const [jobId, setJobId] = useState<string | null>(null)
  const print = useMutation({
    mutationFn: () => receiptPdf(receiptId, { paper }),
    onSuccess: (job) => setJobId(job.id),
  })
  const paperId = `receipt-paper-${receiptId}`

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <FormField id={paperId} label={t("paper")}>
          <NativeSelect
            id={paperId}
            value={paper}
            onChange={(event) => {
              setJobId(null)
              setPaper(event.target.value as Paper)
            }}
          >
            {PAPERS.map((p) => (
              <NativeSelectOption key={p} value={p}>
                {t(`papers.${p}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
        <Button disabled={print.isPending} onClick={() => print.mutate()}>
          <PrinterIcon data-icon="inline-start" />
          {t("print")}
        </Button>
      </div>
      {print.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(print.error))}
        </p>
      )}
      {jobId && <JobProgress jobId={jobId} label={t("making")} />}
    </div>
  )
}
