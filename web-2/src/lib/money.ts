/**
 * Money typed into forms. The API takes and sends whole minor units
 * (poisha, `amount: 125050` = ৳1,250.50); people type taka. Every money
 * input goes through these two, and only `formatMoney` displays money.
 */

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯"

/** Bangla digits as ASCII ones, so typed amounts parse either way. */
export const latinDigits = (text: string) =>
  text.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))

/**
 * Typed taka as minor units: `"1,250.5"`, `"৳ ১২৫০.৫০"` → `125050`.
 * Thousands separators, spaces and the taka sign are ignored. Returns
 * null for empty or anything else: a negative, more than two decimals,
 * letters.
 */
export function parseMoney(text: string): number | null {
  const plain = latinDigits(text).replace(/[\s,৳]/g, "")
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(plain)
  if (!match) return null
  const minor = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
  return Number.isSafeInteger(minor) ? minor : null
}

/** Minor units as an input's value: `125050` → `"1250.50"`, `5000` → `"50"`. */
export function moneyInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return ""
  const whole = Math.floor(minor / 100)
  const fraction = minor % 100
  return fraction === 0
    ? String(whole)
    : `${whole}.${String(fraction).padStart(2, "0")}`
}

/**
 * A percentage typed as text in basis points (the API's unit for percent
 * discounts): `"12.5"` → `1250`. Null when not a number from 0 to 100
 * with at most two decimals.
 */
export function parsePercent(text: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(latinDigits(text).trim())
  if (!match) return null
  const bp = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
  return bp <= 10_000 ? bp : null
}

/** Basis points as an input's value: `1250` → `"12.5"`. */
export const percentInput = (bp: number | null | undefined) =>
  bp === null || bp === undefined ? "" : String(bp / 100)
