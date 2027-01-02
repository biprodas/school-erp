/**
 * What the platform's audit log records (`backend/src/modules/audit/
 * audit-actions.ts`, checked by a test), by what it concerns. Sign-ins are
 * the platform realm's; a school keeps its own. Message keys can't hold a
 * dot, so names use `_`.
 */
export const PLATFORM_ACTIONS = {
  schools: [
    "organization.created",
    "organization.updated",
    "organization.deleted",
    "organization.plan_changed",
    "organization.trial_extended",
    "organization.limits_changed",
    "organization.owner_transferred",
    "organization.activation_resent",
    "organization.slug_changed",
    "signup.completed",
    "membership.created",
    "membership.updated",
    "membership.removed",
  ],
  platform: [
    "plan.updated",
    "platform_user.created",
    "platform_user.updated",
    "platform_user.removed",
    "queue_board.opened",
  ],
  signIn: [
    "auth.login",
    "auth.login_failed",
    "auth.account_locked",
    "auth.google_signin",
    "auth.password_changed",
    "auth.password_reset",
    "auth.logout",
    "auth.logout_all",
    "auth.session_revoked",
    "auth.identity_linked",
    "auth.identity_unlinked",
  ],
} as const

export type PlatformActionArea = keyof typeof PLATFORM_ACTIONS
export const PLATFORM_AREAS = Object.keys(
  PLATFORM_ACTIONS
) as PlatformActionArea[]

export const actionKey = (action: string) => action.replace(".", "_")

/** The filter's value: a whole area or one action. */
export const PLATFORM_ACTION_FILTERS = [
  ...PLATFORM_AREAS,
  ...PLATFORM_AREAS.flatMap(
    (area) => PLATFORM_ACTIONS[area] as readonly string[]
  ),
]

/** `GET /platform/audit-logs?action=` for a filter value. */
export const actionParam = (filter: string) =>
  filter in PLATFORM_ACTIONS
    ? PLATFORM_ACTIONS[filter as PlatformActionArea].join(",")
    : filter
