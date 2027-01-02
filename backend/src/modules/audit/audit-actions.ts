/**
 * Audited action names (`<area>.<event>`). Stored as text, so new actions
 * need no migration; keep them here so filters and the frontend share one
 * list.
 */
export const AUDIT_ACTIONS = {
  // Sign-in and sessions (both realms)
  LOGIN: 'auth.login',
  LOGIN_FAILED: 'auth.login_failed',
  ACCOUNT_LOCKED: 'auth.account_locked',
  ACCOUNT_ACTIVATED: 'auth.account_activated',
  PASSWORD_CHANGED: 'auth.password_changed',
  PASSWORD_RESET: 'auth.password_reset',
  LOGOUT: 'auth.logout',
  LOGOUT_ALL: 'auth.logout_all',
  SESSION_REVOKED: 'auth.session_revoked',
  // Google sign-in (both realms; recorded in the platform log at the
  // callback, the school session itself starts at the handoff as auth.login)
  GOOGLE_SIGNIN: 'auth.google_signin',
  IDENTITY_LINKED: 'auth.identity_linked',
  IDENTITY_UNLINKED: 'auth.identity_unlinked',

  // Roles and permissions
  ROLE_CREATED: 'role.created',
  ROLE_UPDATED: 'role.updated',
  ROLE_DELETED: 'role.deleted',
  ROLE_ASSIGNED: 'role.assigned',
  ROLE_UNASSIGNED: 'role.unassigned',

  // School members
  MEMBER_ADDED: 'member.added',
  MEMBER_UPDATED: 'member.updated',
  MEMBER_REMOVED: 'member.removed',
  MEMBER_ADMIN_GRANTED: 'member.admin_granted',
  MEMBER_ADMIN_REVOKED: 'member.admin_revoked',

  // Settings
  SETTINGS_UPDATED: 'settings.updated',
  SLUG_CHANGED: 'settings.slug_changed',
  DOMAIN_ADDED: 'domain.added',
  DOMAIN_PRIMARY_SET: 'domain.primary_set',
  DOMAIN_PRIMARY_CLEARED: 'domain.primary_cleared',
  DOMAIN_REMOVED: 'domain.removed',
  NOTIFICATION_TEMPLATE_UPDATED: 'notification_template.updated',
  NOTIFICATION_TEMPLATE_RESET: 'notification_template.reset',

  // Onboarding (PRD 6.2)
  ONBOARDING_COMPLETED: 'onboarding.completed',
  ONBOARDING_SKIPPED: 'onboarding.skipped',
  TEMPLATE_APPLIED: 'onboarding.template_applied',

  // Academic structure (PRD 6.4)
  SESSION_ROLLED_OVER: 'academic_year.rolled_over',

  // Staff directory
  EMPLOYEE_INVITED: 'employee.invited',

  // Students and guardians (PRD 6.6)
  SLIP_ISSUED: 'member.slip_issued',
  INVITE_RESENT: 'member.invite_resent',
  STUDENT_STATUS_CHANGED: 'student.status_changed',
  ENROLLMENT_TRANSFERRED: 'enrollment.transferred',
  PROMOTION_COMMITTED: 'promotion.committed',
  PROMOTION_ROLLED_BACK: 'promotion.rolled_back',
  CERTIFICATE_ISSUED: 'certificate.issued',
  CERTIFICATE_REVOKED: 'certificate.revoked',
  IMPORT_COMMITTED: 'import.committed',
  DATA_EXPORTED: 'data.exported',

  // Attendance and leave (PRD 6.7)
  ATTENDANCE_CORRECTED: 'attendance.corrected',
  STUDENT_LEAVE_APPROVED: 'student_leave.approved',
  STUDENT_LEAVE_REJECTED: 'student_leave.rejected',

  // Exams and results (PRD 6.9)
  MARKS_CHANGED: 'marks.changed',
  MARK_SHEETS_APPROVED: 'mark_sheet.approved',
  MARK_SHEET_REOPENED: 'mark_sheet.reopened',
  RESULTS_PUBLISHED: 'results.published',
  RESULT_REMARKS_UPDATED: 'result.remarks_updated',

  // Fees and finance (PRD 6.10)
  INVOICES_GENERATED: 'invoice.generated',
  INVOICE_CANCELLED: 'invoice.cancelled',
  FEE_PAYMENT_RECORDED: 'payment.recorded',
  RECEIPT_CANCELLED: 'receipt.cancelled',
  FEE_DISCOUNT_DECIDED: 'student_discount.decided',
  FEE_ADJUSTMENT_DECIDED: 'adjustment.decided',
  EXPENSE_RECORDED: 'expense.recorded',
  EXPENSE_VOIDED: 'expense.voided',

  // Sensitive data access (PRD 6.3). Recorded without the data itself.
  STUDENT_MEDICAL_VIEWED: 'student_medical.viewed',
  STUDENT_NOTE_SENSITIVE_VIEWED: 'student_note.sensitive_viewed',

  // Platform
  ORGANIZATION_CREATED: 'organization.created',
  ORGANIZATION_UPDATED: 'organization.updated',
  ORGANIZATION_DELETED: 'organization.deleted',
  ORGANIZATION_OWNER_TRANSFERRED: 'organization.owner_transferred',
  ORGANIZATION_PLAN_CHANGED: 'organization.plan_changed',
  ORGANIZATION_TRIAL_EXTENDED: 'organization.trial_extended',
  ORGANIZATION_LIMITS_CHANGED: 'organization.limits_changed',
  ORGANIZATION_SLUG_CHANGED: 'organization.slug_changed',
  ORGANIZATION_ACTIVATION_RESENT: 'organization.activation_resent',
  PLAN_UPDATED: 'plan.updated',
  PLATFORM_USER_CREATED: 'platform_user.created',
  PLATFORM_USER_UPDATED: 'platform_user.updated',
  PLATFORM_USER_REMOVED: 'platform_user.removed',
  SIGNUP_COMPLETED: 'signup.completed',
  MEMBERSHIP_CREATED: 'membership.created',
  MEMBERSHIP_UPDATED: 'membership.updated',
  MEMBERSHIP_REMOVED: 'membership.removed',
  QUEUE_BOARD_OPENED: 'queue_board.opened',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
