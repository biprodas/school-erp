/** Escapes `%`, `_` and `\` for a LIKE pattern. */
export const likeEscape = (text: string) => text.replace(/[\\%_]/g, '\\$&');

/** `%text%` for a partial, case-insensitive match against `lower(...)`. */
export const containsPattern = (text: string) =>
  `%${likeEscape(text.toLowerCase())}%`;
