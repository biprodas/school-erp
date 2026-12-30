import {
  And,
  Equal,
  FindOperator,
  FindOptionsWhere,
  LessThan,
  Like,
  MoreThanOrEqual,
  Or,
} from 'typeorm';
import type { AuditLogFilterBase } from '../dto/filter-audit-log.dto';

interface AuditLogFields {
  action: string;
  entityType: string | null;
  entityId: string | null;
  actorUserId: string | null;
  createdAt: Date;
}

/**
 * `auth.` lists every sign-in event; a full name matches exactly. The DTO
 * only lets `[a-z_.]` through; `_` is a LIKE wildcard, so escape it.
 */
function actionMatch(action: string): FindOperator<string> {
  return action.endsWith('.')
    ? Like(`${action.replace(/_/g, '\\_')}%`)
    : Equal(action);
}

/** Find conditions for the filters both audit logs share. */
export function auditLogWhere<T extends AuditLogFields>(
  filter: AuditLogFilterBase & { from?: string; to?: string },
): FindOptionsWhere<T> {
  const where: FindOptionsWhere<AuditLogFields> = {};
  if (filter.action) {
    const matches = filter.action.split(',').map(actionMatch);
    where.action = matches.length > 1 ? Or(...matches) : matches[0];
  }
  if (filter.entityType) where.entityType = filter.entityType;
  if (filter.entityId) where.entityId = filter.entityId;
  if (filter.actorUserId) where.actorUserId = filter.actorUserId;
  const from = filter.from ? MoreThanOrEqual(new Date(filter.from)) : null;
  const to = filter.to ? LessThan(new Date(filter.to)) : null;
  if (from && to) where.createdAt = And(from, to);
  else if (from ?? to) where.createdAt = (from ?? to)!;
  return where as FindOptionsWhere<T>;
}
