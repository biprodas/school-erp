import type { AuditLog } from '../entities/audit-log.entity';
import type { AuditLogEntryDto } from '../dto/audit-log-entry.dto';

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

/** A mark import or a class's register can mention hundreds of students. */
const MAX_IDS_PER_ROW = 500;

/** Every id in a row: the actor, the entity and those in its details. */
export function idsIn(row: AuditLog): string[] {
  const details = { before: row.before, after: withoutTyped(row) };
  const text = `${row.actorUserId} ${row.entityId} ${JSON.stringify(details)}`;
  return [...new Set(text.match(UUID) ?? [])].slice(0, MAX_IDS_PER_ROW);
}

/** What was typed at a failed sign-in is anyone's text, not our ids. */
function withoutTyped(row: AuditLog) {
  if (!row.after || !('identifier' in row.after)) return row.after;
  return { ...row.after, identifier: undefined };
}

/** Users the log itself vouches for: who acted, and members acted on. */
export function knownUsersIn(rows: AuditLog[]): string[] {
  const ids = rows.flatMap((row) => [
    row.actorUserId,
    row.entityType === 'user' ? row.entityId : null,
  ]);
  return [...new Set(ids.filter((id): id is string => id !== null))];
}

export function withNames(
  row: AuditLog,
  found: ReadonlyMap<string, string>,
): AuditLogEntryDto {
  const names: Record<string, string> = {};
  for (const id of idsIn(row)) {
    const name = found.get(id);
    if (name) names[id] = name;
  }
  // A deleted role (or anything recorded with its name) keeps that name.
  const recorded = row.before?.name ?? row.after?.name;
  return {
    ...row,
    actorName: (row.actorUserId && names[row.actorUserId]) || null,
    entityName:
      (row.entityId && names[row.entityId]) ||
      (typeof recorded === 'string' ? recorded : null),
    names,
  };
}
