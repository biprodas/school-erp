import { personSearch } from './person-search';

describe('personSearch', () => {
  it('matches name and email, with wildcards escaped', () => {
    expect(personSearch('u', ' 50%_x ')).toEqual({
      sql: '(u.name ILIKE :person OR u.email ILIKE :person)',
      params: { person: '%50\\%\\_x%' },
    });
  });

  it.each(['01712-345678', '+880 1712 345678', '8801712345678'])(
    'matches the stored phone for %s',
    (typed) => {
      const { sql, params } = personSearch('u', typed);
      expect(sql).toContain('u.phone LIKE :personPhone');
      expect(params.personPhone).toBe('%1712345678%');
    },
  );
});
