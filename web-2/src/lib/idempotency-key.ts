/**
 * A fresh key for one user action, sent as `Idempotency-Key` so a retried
 * write happens once. A version 4 UUID built from `getRandomValues`:
 * `crypto.randomUUID` exists only in secure contexts, and schools on a
 * plain-HTTP address (and `*.lvh.me` in development) aren't one.
 */
export function newIdempotencyKey(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-")
}
