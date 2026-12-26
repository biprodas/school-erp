import { E2E } from "./env"

/**
 * HTML entities in a mail body: Handlebars escapes `=`, `/` and quotes in
 * the links it renders (`?token&#x3D;…`), which mail clients decode.
 */
const decodeEntities = (html: string) =>
  html
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")

interface MailSummary {
  ID: string
  Created: string
}

/**
 * The newest email to `to` whose body matches `pattern`, polling Mailpit
 * (the backend sends mail from a queue). Returns the first capture group.
 */
export async function linkFromMail(
  to: string,
  pattern: RegExp,
  { timeoutMs = 30_000 }: { timeoutMs?: number } = {}
): Promise<string> {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    const list = (await (
      await fetch(
        `${E2E.mailpit}/search?query=${encodeURIComponent(`to:${to}`)}`
      )
    ).json()) as { messages?: MailSummary[] }
    for (const summary of list.messages ?? []) {
      const message = (await (
        await fetch(`${E2E.mailpit}/message/${summary.ID}`)
      ).json()) as { HTML?: string; Text?: string }
      const match = pattern.exec(
        decodeEntities(message.HTML || message.Text || "")
      )
      if (match?.[1]) return match[1]
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(
    `No email to ${to} matching ${pattern} within ${timeoutMs} ms`
  )
}
