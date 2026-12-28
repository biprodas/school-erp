/** One CSV cell: quoted when it holds a comma, quote or line break. */
const cell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Rows (the first one the header) as CSV text, CRLF line ends. */
export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  rows.map((row) => row.map(cell).join(",")).join("\r\n")

/**
 * Downloads rows as a `.csv` file. It starts with a byte-order mark, so
 * Excel reads it as UTF-8 and shows Bangla names correctly.
 */
export function downloadCsv(
  filename: string,
  rows: (string | number | null | undefined)[][]
) {
  const blob = new Blob(["\uFEFF", toCsv(rows)], {
    type: "text/csv;charset=utf-8",
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
