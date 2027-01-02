/**
 * What platform staff may do in the console: `PLATFORM_PERMISSIONS` of the
 * backend (`common/auth/platform-permissions.ts`, checked by a test). The
 * session carries the keys of the signed-in person's role.
 */
export const PLATFORM_PERMISSIONS = [
  "console:access",
  "organizations:read",
  "organizations:support",
  "organizations:manage",
  "plans:read",
  "plans:manage",
  "platform_users:read",
  "platform_users:manage",
  "audit:read",
  "queues:manage",
] as const

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number]

/** Platform roles that open the console (`PlatformRole` without `user`). */
export const STAFF_ROLES = [
  "super_admin",
  "admin",
  "support",
  "developer",
] as const

export type StaffRole = (typeof STAFF_ROLES)[number]
