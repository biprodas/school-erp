import { likeEscape } from './like';

/**
 * A WHERE condition matching part of a user's name, email or phone.
 * Phones are stored as +8801…: they match however the number was typed.
 */
export function personSearch(
  alias: string,
  q: string,
): { sql: string; params: Record<string, string> } {
  const text = q.trim();
  const digits = /^[\d\s+-]+$/.test(text)
    ? text.replace(/\D/g, '').replace(/^(880|0)/, '')
    : '';
  return {
    sql: `(${alias}.name ILIKE :person OR ${alias}.email ILIKE :person${
      digits ? ` OR ${alias}.phone LIKE :personPhone` : ''
    })`,
    params: {
      person: `%${likeEscape(text)}%`,
      ...(digits && { personPhone: `%${digits}%` }),
    },
  };
}
