import type { AuditLog } from '../entities/audit-log.entity';
import { idsIn, knownUsersIn, withNames } from './audit-names';

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const row = (extra: Partial<AuditLog>) =>
  ({
    actorUserId: null,
    entityType: null,
    entityId: null,
    before: null,
    after: null,
    ...extra,
  }) as AuditLog;

describe('audit names', () => {
  it('finds ids in keys, values and lists', () => {
    const ids = idsIn(
      row({
        actorUserId: ID(1),
        entityId: ID(2),
        before: { [`${ID(3)}:${ID(4)}`]: '40' },
        after: { roleIds: [ID(5)] },
      }),
    );
    expect(ids.sort()).toEqual([1, 2, 3, 4, 5].map(ID));
  });

  it('never looks up what was typed at a failed sign-in', () => {
    expect(idsIn(row({ after: { identifier: ID(7) } }))).toEqual([]);
  });

  it('vouches only for actors and members acted on', () => {
    expect(
      knownUsersIn([
        row({ actorUserId: ID(1), entityType: 'role', entityId: ID(2) }),
        row({ entityType: 'user', entityId: ID(3), after: { x: ID(4) } }),
      ]),
    ).toEqual([ID(1), ID(3)]);
  });

  it('keeps the recorded name of something deleted', () => {
    const named = withNames(
      row({ actorUserId: ID(1), entityId: ID(2), before: { name: 'Coach' } }),
      new Map([[ID(1), 'Rina']]),
    );
    expect(named).toMatchObject({
      actorName: 'Rina',
      entityName: 'Coach',
      names: { [ID(1)]: 'Rina' },
    });
  });
});
