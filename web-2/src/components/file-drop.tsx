"use client"

import { UploadIcon } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useRef, useState, type DragEvent } from "react"

import { Spinner } from "~/components/ui/spinner"
import {
  acceptFor,
  checkFile,
  typesFor,
  UPLOAD_PURPOSES,
  type UploadPurpose,
} from "~/lib/files/file-purposes"
import { formatNumber } from "~/lib/format"
import { cn } from "~/lib/utils"

/**
 * Choose or drop a file for an upload `purpose`. A wrong type or a file
 * too large is refused here with a message; a good one goes to `onFile`,
 * where the feature uploads it through its own endpoint.
 */
export function FileDrop({
  purpose,
  label,
  onFile,
  uploading,
  disabled,
  error,
  className,
}: {
  purpose: UploadPurpose
  label: string
  onFile: (file: File) => void
  uploading?: boolean
  disabled?: boolean
  /** A failure from the upload itself. */
  error?: string | null
  className?: string
}) {
  const t = useTranslations("files")
  const numerals = useLocale() === "bn" ? "bn" : "en"
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const busy = uploading || disabled
  const maxMb = UPLOAD_PURPOSES[purpose].maxBytes / (1024 * 1024)
  const hint = t("hint", {
    types: typesFor(purpose),
    size: formatNumber(maxMb, { numerals }),
  })

  function choose(file: File | undefined) {
    if (!file || busy) return
    const issue = checkFile(file, purpose)
    if (issue) {
      setProblem(
        issue === "type"
          ? t("wrongType", { types: typesFor(purpose) })
          : t("tooLarge", { size: formatNumber(maxMb, { numerals }) })
      )
      return
    }
    setProblem(null)
    onFile(file)
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    choose(event.dataTransfer.files[0])
  }

  const message = problem ?? error

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={id}
        onDragOver={(event) => {
          event.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-ring/30 hover:bg-muted/50",
          dragging && "border-primary bg-primary/5",
          busy && "pointer-events-none opacity-60",
          message && "border-destructive"
        )}
      >
        {uploading ? (
          <Spinner aria-hidden />
        ) : (
          <UploadIcon className="size-5 text-muted-foreground" aria-hidden />
        )}
        <span className="font-medium">
          {uploading ? t("uploading") : label}
        </span>
        <span className="text-xs text-muted-foreground">{hint}</span>
        <input
          ref={input}
          id={id}
          type="file"
          className="sr-only"
          accept={acceptFor(purpose)}
          disabled={busy}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          onChange={(event) => {
            choose(event.target.files?.[0])
            // The same file can be chosen again after a failure.
            event.target.value = ""
          }}
        />
      </label>
      {message && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  )
}
