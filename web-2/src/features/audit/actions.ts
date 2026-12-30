/**
 * What a school's audit log records (`backend/src/modules/audit/
 * audit-actions.ts`, checked by a test), by the part of the school it
 * belongs to. Message keys can't hold a dot, so names use `_`: see
 * `actionKey`.
 */
export const ACTIONS = {
  signIn: [
    "auth.login",
    "auth.login_failed",
    "auth.account_locked",
    "auth.account_activated",
    "auth.password_changed",
    "auth.password_reset",
    "auth.logout",
    "auth.logout_all",
    "auth.session_revoked",
    "auth.identity_linked",
    "auth.identity_unlinked",
  ],
  people: [
    "member.added",
    "member.updated",
    "member.removed",
    "member.admin_granted",
    "member.admin_revoked",
    "member.invite_resent",
    "member.slip_issued",
    "employee.invited",
    "role.created",
    "role.updated",
    "role.deleted",
    "role.assigned",
    "role.unassigned",
  ],
  students: [
    "student.status_changed",
    "enrollment.transferred",
    "promotion.committed",
    "promotion.rolled_back",
    "certificate.issued",
    "certificate.revoked",
    "student_medical.viewed",
    "student_note.sensitive_viewed",
  ],
  attendance: [
    "attendance.corrected",
    "student_leave.approved",
    "student_leave.rejected",
  ],
  results: [
    "marks.changed",
    "mark_sheet.approved",
    "mark_sheet.reopened",
    "results.published",
    "result.remarks_updated",
  ],
  fees: [
    "invoice.generated",
    "invoice.cancelled",
    "payment.recorded",
    "receipt.cancelled",
    "student_discount.decided",
    "adjustment.decided",
    "expense.recorded",
    "expense.voided",
  ],
  school: [
    "settings.updated",
    "settings.slug_changed",
    "domain.added",
    "domain.primary_set",
    "domain.primary_cleared",
    "domain.removed",
    "notification_template.updated",
    "notification_template.reset",
    "academic_year.rolled_over",
    "onboarding.completed",
    "onboarding.skipped",
    "onboarding.template_applied",
    "import.committed",
    "data.exported",
  ],
} as const

export type ActionArea = keyof typeof ACTIONS
export const AREAS = Object.keys(ACTIONS) as ActionArea[]

export const actionKey = (action: string) => action.replace(".", "_")

/** The filter's value: a whole area or one action. */
export const ACTION_FILTERS = [
  ...AREAS,
  ...AREAS.flatMap((area) => ACTIONS[area] as readonly string[]),
]

/** `GET /audit-logs?action=` for a filter value. */
export const actionParam = (filter: string) =>
  filter in ACTIONS ? ACTIONS[filter as ActionArea].join(",") : filter
