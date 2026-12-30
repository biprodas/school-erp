import type { PermissionGroupDto } from "~/api/generated/model"

/**
 * The permission catalog's resources (`backend/src/modules/rbac/
 * permissions.catalog.ts`, checked by a test) by the part of the school
 * they belong to, in the order of the sidebar.
 */
export const AREAS = {
  students: [
    "students",
    "guardians",
    "student_documents",
    "student_medical",
    "student_notes",
    "enrollments",
    "student_subjects",
    "promotions",
    "id_cards",
    "certificates",
  ],
  attendance: [
    "attendance",
    "student_leaves",
    "attendance_statuses",
    "holidays",
  ],
  exams: ["exams", "results", "report_cards", "grading_systems"],
  finance: ["fees", "expenses", "ledger"],
  academics: [
    "academic_years",
    "terms",
    "classes",
    "sections",
    "subjects",
    "subject_groups",
    "class_subjects",
    "class_subject_groups",
    "class_teachers",
    "subject_teachers",
    "shifts",
    "rooms",
    "periods",
    "timetables",
  ],
  staff: ["employees", "departments", "designations"],
  communication: ["notices", "communication"],
  administration: [
    "dashboard_admin",
    "dashboard_teacher",
    "dashboard_accountant",
    "users",
    "roles",
    "audit",
    "settings",
    "domains",
    "onboarding",
  ],
  portal: ["portal"],
} as const

export type Area = keyof typeof AREAS

/** The catalog by area; a resource with no area yet goes under the last. */
export function byArea(catalog: PermissionGroupDto[]) {
  const known = new Map(
    Object.entries(AREAS).flatMap(([area, resources]) =>
      resources.map((resource) => [resource as string, area as Area] as const)
    )
  )
  return (Object.keys(AREAS) as Area[])
    .map((area) => ({
      area,
      groups: catalog
        .filter((g) => (known.get(g.resource) ?? "administration") === area)
        .sort((a, b) => rank(area, a.resource) - rank(area, b.resource)),
    }))
    .filter(({ groups }) => groups.length > 0)
}

const rank = (area: Area, resource: string) => {
  const at = (AREAS[area] as readonly string[]).indexOf(resource)
  return at === -1 ? Infinity : at
}

/**
 * Turns a key on or off. Doing anything with a resource needs seeing it:
 * turning an action on turns its `read` on too, and turning `read` off
 * turns the rest off.
 */
export function toggle(
  held: ReadonlySet<string>,
  group: PermissionGroupDto,
  key: string,
  on: boolean
): Set<string> {
  const next = new Set(held)
  const read = `${group.resource}:read`
  if (on) {
    next.add(key)
    if (group.permissions.some((p) => p.key === read)) next.add(read)
  } else {
    next.delete(key)
    if (key === read) for (const p of group.permissions) next.delete(p.key)
  }
  return next
}

/** Roles of guardians and students: portal only, so nothing to choose. */
export const isPortalRole = (role: { permissions: string[] }) =>
  role.permissions.some((key) => key.startsWith("portal:"))
