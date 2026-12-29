import { MarkSheetStatus } from '../enums/exam.enum';
import { sheetActions, type SheetAccess } from './mark-sheet-actions';

const sheet = (status: MarkSheetStatus) => ({
  status,
  sectionId: 'a',
  classSubjectId: 'physics',
});
const admin: SheetAccess = {
  enter: null,
  verify: null,
  approve: null,
  reopen: null,
};
const none: SheetAccess = { enter: [], verify: [], approve: [], reopen: [] };

describe('sheetActions', () => {
  it.each([
    [MarkSheetStatus.DRAFT, false, ['submit']],
    [MarkSheetStatus.SUBMITTED, false, ['approve', 'reopen']],
    [MarkSheetStatus.SUBMITTED, true, ['verify', 'reopen']],
    [MarkSheetStatus.VERIFIED, true, ['approve', 'reopen']],
    // The step was switched off after a sheet was verified.
    [MarkSheetStatus.VERIFIED, false, ['approve', 'reopen']],
    [MarkSheetStatus.APPROVED, true, ['reopen']],
    [MarkSheetStatus.PUBLISHED, false, ['reopen']],
  ])('%s, verify step %s: %j', (status, verifyStep, expected) => {
    expect(sheetActions(sheet(status), admin, verifyStep)).toEqual(expected);
  });

  it('keeps to the subjects taught and the sections reached', () => {
    const draft = sheet(MarkSheetStatus.DRAFT);
    const submitted = sheet(MarkSheetStatus.SUBMITTED);
    const teaches = (classSubjectId: string) => ({
      ...none,
      enter: [{ sectionId: 'a', classSubjectId }],
    });
    expect(sheetActions(draft, teaches('physics'), false)).toEqual(['submit']);
    expect(sheetActions(draft, teaches('bangla'), false)).toEqual([]);
    expect(sheetActions(submitted, teaches('physics'), false)).toEqual([]);
    expect(sheetActions(submitted, { ...none, approve: ['b'] }, false)).toEqual(
      [],
    );
    expect(sheetActions(submitted, { ...none, approve: ['a'] }, false)).toEqual(
      ['approve'],
    );
  });
});
