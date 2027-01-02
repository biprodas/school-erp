type Details = Record<string, unknown> | null

/** One line of a change: what (`path`, outermost first), was and is. */
export type Change =
  | { path: string[]; kind: "value"; before: unknown; after: unknown }
  | { path: string[]; kind: "list"; added: unknown[]; removed: unknown[] }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isSame = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * What differs between an audit row's `before` and `after`, field by
 * field into nested groups; lists show what was added and removed. With
 * only one of them (something created, deleted or just noted) every field
 * in it is listed.
 */
export function changesOf(before: Details, after: Details): Change[] {
  const walk = (a: unknown, b: unknown, path: string[]): Change[] => {
    if (isRecord(a) || isRecord(b)) {
      const left = isRecord(a) ? a : {}
      const right = isRecord(b) ? b : {}
      return [
        ...new Set([...Object.keys(left), ...Object.keys(right)]),
      ].flatMap((key) => walk(left[key], right[key], [...path, key]))
    }
    if (isSame(a, b)) return []
    if (Array.isArray(a) && Array.isArray(b)) {
      const lacks = (list: unknown[]) => (item: unknown) =>
        !list.some((other) => isSame(other, item))
      const added = b.filter(lacks(a))
      const removed = a.filter(lacks(b))
      // Only the order changed: show both whole.
      if (added.length || removed.length) {
        return [{ path, kind: "list", added, removed }]
      }
    }
    return [{ path, kind: "value", before: a, after: b }]
  }
  return walk(before, after, [])
}
