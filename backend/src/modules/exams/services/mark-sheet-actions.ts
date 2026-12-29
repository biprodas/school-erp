import type { AccessScope } from '~/modules/access-scope/access-scope.service';
import { PERMISSIONS } from '~/modules/rbac/permissions.catalog';
import { MarkSheetAction, MarkSheetStatus } from '../enums/exam.enum';

type Sections = string[] | null;

/** What the caller reaches with each results permission (null = all). */
export interface SheetAccess {
  enter: { sectionId: string; classSubjectId: string }[] | null;
  verify: Sections;
  approve: Sections;
  reopen: Sections;
}

export interface SheetRef {
  status: MarkSheetStatus;
  sectionId: string;
  classSubjectId: string;
}

export async function sheetAccess(scope: AccessScope): Promise<SheetAccess> {
  return {
    enter: await scope.subjectAssignments(PERMISSIONS.RESULTS_ENTER),
    verify: await scope.sections(PERMISSIONS.RESULTS_VERIFY),
    approve: await scope.sections(PERMISSIONS.RESULTS_APPROVE),
    reopen: await scope.sections(PERMISSIONS.RESULTS_REOPEN),
  };
}

export const canEnterSheet = (
  sheet: Omit<SheetRef, 'status'>,
  { enter }: SheetAccess,
): boolean =>
  enter === null ||
  enter.some(
    (r) =>
      r.sectionId === sheet.sectionId &&
      r.classSubjectId === sheet.classSubjectId,
  );

/** The statuses a sheet can be approved from. */
export const approvableStatuses = (verifyStep: boolean): MarkSheetStatus[] =>
  verifyStep
    ? [MarkSheetStatus.VERIFIED]
    : [MarkSheetStatus.SUBMITTED, MarkSheetStatus.VERIFIED];

/**
 * The workflow steps the caller may take on a sheet now, in order. Hints
 * for the screens: each endpoint checks its own again.
 */
export function sheetActions(
  sheet: SheetRef,
  access: SheetAccess,
  verifyStep: boolean,
): MarkSheetAction[] {
  const reaches = (sections: Sections) =>
    sections === null || sections.includes(sheet.sectionId);
  const { status } = sheet;
  const actions: MarkSheetAction[] = [];
  if (status === MarkSheetStatus.DRAFT && canEnterSheet(sheet, access)) {
    actions.push(MarkSheetAction.SUBMIT);
  }
  if (
    verifyStep &&
    status === MarkSheetStatus.SUBMITTED &&
    reaches(access.verify)
  ) {
    actions.push(MarkSheetAction.VERIFY);
  }
  if (
    approvableStatuses(verifyStep).includes(status) &&
    reaches(access.approve)
  ) {
    actions.push(MarkSheetAction.APPROVE);
  }
  if (status !== MarkSheetStatus.DRAFT && reaches(access.reopen)) {
    actions.push(MarkSheetAction.REOPEN);
  }
  return actions;
}
