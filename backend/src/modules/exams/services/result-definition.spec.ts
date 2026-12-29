import { ResultDefinitionAction } from '../enums/exam.enum';
import {
  definitionActions,
  definitionStatus,
} from './result-definition.service';

const at = (day: number) => new Date(Date.UTC(2026, 5, day));
const never = { computedAt: null, publishedAt: null };
const done = { sheets: 2, approved: 2 };

describe('definitionStatus', () => {
  it('waits for an exam that has no mark sheets yet', () => {
    const status = definitionStatus(
      never,
      [done, { sheets: 0, approved: 0 }],
      [at(1)],
    );
    expect(status).toMatchObject({
      sheets: 2,
      approved: 2,
      allApproved: false,
    });
  });

  it('is current only when tabulated after the last approval', () => {
    const status = (computedAt: Date | null) =>
      definitionStatus({ ...never, computedAt }, [done], [at(1), at(3)]);
    expect(status(null)).toMatchObject({ allApproved: true, current: false });
    expect(status(at(2)).current).toBe(false);
    expect(status(at(3)).current).toBe(true);
  });

  it('is not current after a sheet is reopened, though still published', () => {
    expect(
      definitionStatus(
        { computedAt: at(3), publishedAt: at(4) },
        [{ sheets: 2, approved: 1 }],
        [at(1)],
      ),
    ).toMatchObject({ current: false, published: true });
  });
});

describe('definitionActions', () => {
  const { TABULATE, PUBLISH, DELETE } = ResultDefinitionAction;
  const all = { approve: true, publish: true };
  const of = (over: object, examId: string | null = null) => ({
    examId,
    status: {
      sheets: 2,
      approved: 2,
      allApproved: true,
      current: true,
      published: false,
      ...over,
    },
  });

  it('offers what the results are ready for', () => {
    expect(definitionActions(of({}), all)).toEqual([TABULATE, PUBLISH, DELETE]);
    expect(definitionActions(of({ current: false }), all)).toEqual([
      TABULATE,
      DELETE,
    ]);
    expect(
      definitionActions(of({ allApproved: false, current: false }, 'e'), all),
    ).toEqual([]);
    expect(definitionActions(of({ published: true }), all)).toEqual([TABULATE]);
  });

  it('offers nothing without the keys', () => {
    expect(
      definitionActions(of({}), { approve: false, publish: false }),
    ).toEqual([]);
  });
});
