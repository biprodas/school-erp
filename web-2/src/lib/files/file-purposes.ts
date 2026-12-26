/**
 * What each upload accepts: the backend's `FILE_PURPOSES`
 * (`backend/src/modules/files/file-purposes.ts`, checked by a test), so a
 * wrong type or a file too large is refused before it is sent. The
 * backend checks again by the file's actual bytes.
 */

const MB = 1024 * 1024

export const MIME = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
} as const

type Mime = (typeof MIME)[keyof typeof MIME]

const IMAGES = [MIME.png, MIME.jpeg, MIME.webp] as const

export const UPLOAD_PURPOSES = {
  student_photo: { mimes: IMAGES, maxBytes: 2 * MB },
  employee_photo: { mimes: IMAGES, maxBytes: 2 * MB },
  student_document: { mimes: [...IMAGES, MIME.pdf], maxBytes: 10 * MB },
  org_logo: { mimes: IMAGES, maxBytes: 2 * MB },
  signature: { mimes: IMAGES, maxBytes: 1 * MB },
  home_image: { mimes: IMAGES, maxBytes: 5 * MB },
  attachment: { mimes: [...IMAGES, MIME.pdf], maxBytes: 10 * MB },
  import: { mimes: [MIME.xlsx, MIME.csv], maxBytes: 10 * MB },
} as const satisfies Record<
  string,
  { mimes: readonly Mime[]; maxBytes: number }
>

export type UploadPurpose = keyof typeof UPLOAD_PURPOSES

/** Short names people know, for the hint under the drop zone. */
const LABELS: Record<Mime, string> = {
  [MIME.png]: "PNG",
  [MIME.jpeg]: "JPG",
  [MIME.webp]: "WebP",
  [MIME.pdf]: "PDF",
  [MIME.xlsx]: "XLSX",
  [MIME.csv]: "CSV",
}

/** File extensions browsers may report instead of (or without) a type. */
const EXTENSIONS: Record<Mime, string[]> = {
  [MIME.png]: [".png"],
  [MIME.jpeg]: [".jpg", ".jpeg"],
  [MIME.webp]: [".webp"],
  [MIME.pdf]: [".pdf"],
  [MIME.xlsx]: [".xlsx"],
  [MIME.csv]: [".csv"],
}

/** `accept` for an `<input type="file">`. */
export const acceptFor = (purpose: UploadPurpose) =>
  UPLOAD_PURPOSES[purpose].mimes
    .flatMap((mime) => [mime, ...EXTENSIONS[mime]])
    .join(",")

/** "PNG, JPG, WebP" */
export const typesFor = (purpose: UploadPurpose) =>
  UPLOAD_PURPOSES[purpose].mimes.map((mime) => LABELS[mime]).join(", ")

export type FileProblem = "type" | "size" | null

/** Why `file` can't be uploaded for `purpose`, or null when it can. */
export function checkFile(file: File, purpose: UploadPurpose): FileProblem {
  const { mimes, maxBytes } = UPLOAD_PURPOSES[purpose]
  const name = file.name.toLowerCase()
  const typeOk = (mimes as readonly string[]).includes(file.type)
    ? true
    : mimes.some((mime) => EXTENSIONS[mime].some((ext) => name.endsWith(ext)))
  if (!typeOk) return "type"
  if (file.size > maxBytes) return "size"
  return null
}
