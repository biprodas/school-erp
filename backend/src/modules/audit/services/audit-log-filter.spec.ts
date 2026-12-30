import { FindOperator } from 'typeorm';
import { auditLogWhere } from './audit-log-filter';

describe('auditLogWhere', () => {
  const op = (value: unknown) => value as FindOperator<unknown>;

  it('matches a full action exactly', () => {
    const { action } = auditLogWhere({ action: 'auth.account_locked' });
    expect(op(action).type).toBe('equal');
    expect(op(action).value).toBe('auth.account_locked');
  });

  it('treats an action ending in "." as a prefix, escaping "_"', () => {
    const { action } = auditLogWhere({ action: 'role_x.' });
    expect(op(action).type).toBe('like');
    expect(op(action).value).toBe('role\\_x.%');
  });

  it('matches any of several actions', () => {
    const { action } = auditLogWhere({ action: 'role.,member.removed' });
    expect(op(action).type).toBe('or');
  });

  it('filters by entity, actor and a time window', () => {
    const where = auditLogWhere({
      entityType: 'user',
      entityId: 'u9',
      actorUserId: 'a1',
      from: '2026-10-01T00:00:00Z',
      to: '2026-10-02T00:00:00Z',
    });
    expect(where).toMatchObject({
      entityType: 'user',
      entityId: 'u9',
      actorUserId: 'a1',
    });
    expect(op(where.createdAt).type).toBe('and');
  });

  it('uses a single bound when only one is given', () => {
    const where = auditLogWhere({ from: '2026-10-01T00:00:00Z' });
    expect(op(where.createdAt).type).toBe('moreThanOrEqual');
  });
});
