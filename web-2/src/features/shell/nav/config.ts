import {
  BanknoteIcon,
  BookOpenIcon,
  BriefcaseBusinessIcon,
  CalendarCheckIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  HeartHandshakeIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  MegaphoneIcon,
  MessagesSquareIcon,
  ReceiptIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import type messages from "../../../../messages/en.json"
import type { Requirement } from "~/features/access/permissions"
import type { PlanModule } from "~/features/access/plan-modules"

/** A label under `nav.labels` in the message catalogs. */
export type NavLabel = keyof (typeof messages)["nav"]["labels"]
export type NavCategoryLabel = keyof (typeof messages)["nav"]["categories"]

export interface NavItem extends Requirement {
  id: NavLabel
  href: string
  /** Active only on this exact path, not below it. */
  exact?: boolean
  /** The plan module behind the screen: badged when the plan lacks it. */
  module?: PlanModule
  /** A count of things waiting there, badged when not zero. */
  count?: NavCount
}

/** Counts the sidebar can show (`nav-counts.tsx`). */
export type NavCount = "feeApprovals"

/** A sidebar entry: a link of its own (`href`) or a group of `items`. */
export interface NavMenu extends Requirement {
  id: NavLabel
  icon: LucideIcon
  href?: string
  exact?: boolean
  items?: NavItem[]
}

export interface NavCategory {
  id: NavCategoryLabel
  menus: NavMenu[]
}

/**
 * The staff sidebar (doc/frontend-implementation-plan.md 5.4), trimmed to
 * what the MVP backend covers. Items name the permission key
 * (`backend/src/modules/rbac/permissions.catalog.ts`) of the endpoint
 * behind the screen, never a role: custom roles make role names wrong.
 * A screen that isn't built yet opens "Coming soon"
 * (`app/school/app/[...slug]`).
 */
export const NAV: NavCategory[] = [
  {
    id: "overview",
    menus: [
      {
        id: "dashboard",
        icon: LayoutDashboardIcon,
        href: "/app",
        exact: true,
      },
      {
        id: "reports",
        icon: ChartColumnIcon,
        href: "/app/reports",
        permission: [
          "attendance:read",
          "fees:read",
          "results:read",
          "students:read",
        ],
      },
    ],
  },
  {
    id: "academics",
    menus: [
      {
        id: "academicSetup",
        icon: BookOpenIcon,
        items: [
          {
            id: "sessions",
            href: "/app/academics/sessions",
            permission: "academic_years:read",
          },
          {
            id: "classes",
            href: "/app/academics/classes",
            permission: "classes:read",
          },
          {
            id: "subjects",
            href: "/app/academics/subjects",
            permission: "subjects:read",
          },
          {
            id: "curriculum",
            href: "/app/academics/curriculum",
            permission: "class_subjects:read",
          },
          {
            id: "teacherAssignments",
            href: "/app/academics/teachers",
            permission: ["class_teachers:read", "subject_teachers:read"],
          },
          {
            id: "shiftsRooms",
            href: "/app/academics/shifts-rooms",
            permission: ["shifts:read", "rooms:read"],
          },
        ],
      },
      {
        id: "attendance",
        icon: CalendarCheckIcon,
        items: [
          {
            id: "takeAttendance",
            href: "/app/attendance/take",
            permission: "attendance:take",
          },
          {
            id: "registers",
            href: "/app/attendance/registers",
            permission: "attendance:read",
          },
          {
            id: "leaveRequests",
            href: "/app/attendance/leaves",
            permission: "student_leaves:read",
          },
          {
            id: "holidays",
            href: "/app/attendance/holidays",
            permission: "holidays:read",
          },
        ],
      },
      {
        id: "exams",
        icon: ClipboardListIcon,
        items: [
          {
            id: "examList",
            href: "/app/exams",
            permission: "exams:read",
          },
          {
            id: "markEntry",
            href: "/app/exams/marks",
            permission: [
              "results:enter",
              "results:verify",
              "results:approve",
              "results:reopen",
            ],
          },
          {
            id: "results",
            href: "/app/exams/results",
            permission: "results:read",
          },
          {
            id: "reportCards",
            href: "/app/exams/report-cards",
            permission: "report_cards:print",
            module: "report_cards",
          },
          {
            id: "grading",
            href: "/app/exams/grading",
            permission: "grading_systems:read",
          },
        ],
      },
    ],
  },
  {
    id: "people",
    menus: [
      {
        id: "students",
        icon: UsersIcon,
        items: [
          {
            id: "studentDirectory",
            href: "/app/students",
            permission: "students:read",
          },
          {
            id: "admitStudent",
            href: "/app/students/new",
            permission: "students:create",
          },
          {
            id: "importStudents",
            href: "/app/students/import",
            permission: "students:import",
          },
          {
            id: "promotions",
            href: "/app/students/promotions",
            permission: "promotions:read",
          },
          {
            id: "idCards",
            href: "/app/students/id-cards",
            permission: "id_cards:print",
          },
          {
            id: "certificates",
            href: "/app/students/certificates",
            permission: "certificates:read",
          },
        ],
      },
      {
        id: "guardians",
        icon: HeartHandshakeIcon,
        href: "/app/guardians",
        permission: "guardians:read",
      },
      {
        id: "staff",
        icon: BriefcaseBusinessIcon,
        items: [
          {
            id: "staffDirectory",
            href: "/app/staff",
            permission: "employees:read",
          },
          {
            id: "departments",
            href: "/app/staff/departments",
            permission: "departments:read",
          },
          {
            id: "designations",
            href: "/app/staff/designations",
            permission: "designations:read",
          },
        ],
      },
    ],
  },
  {
    id: "finance",
    menus: [
      {
        id: "fees",
        icon: BanknoteIcon,
        items: [
          {
            id: "collectFees",
            href: "/app/fees/collect",
            permission: "fees:collect",
          },
          {
            id: "invoices",
            href: "/app/fees/invoices",
            permission: "fees:read",
          },
          {
            id: "payments",
            href: "/app/fees/payments",
            permission: ["fees:collect", "ledger:read"],
          },
          {
            id: "feeReports",
            href: "/app/fees/reports",
            permission: "fees:read",
          },
          {
            id: "feeSetup",
            href: "/app/fees/setup",
            permission: "fees:setup",
          },
          {
            id: "approvals",
            href: "/app/fees/approvals",
            permission: "fees:approve_waiver",
            count: "feeApprovals",
          },
        ],
      },
      {
        id: "expenses",
        icon: ReceiptIcon,
        href: "/app/expenses",
        permission: ["expenses:manage", "ledger:read"],
      },
      {
        id: "ledger",
        icon: LandmarkIcon,
        href: "/app/ledger",
        permission: "ledger:read",
      },
    ],
  },
  {
    id: "communication",
    menus: [
      {
        id: "notices",
        icon: MegaphoneIcon,
        href: "/app/notices",
        permission: "notices:read",
      },
      {
        id: "communication",
        icon: MessagesSquareIcon,
        items: [
          {
            id: "communicationLog",
            href: "/app/communication/log",
            permission: "communication:read",
          },
          {
            id: "notificationTemplates",
            href: "/app/communication/templates",
            permission: "communication:manage",
          },
        ],
      },
    ],
  },
  {
    id: "administration",
    menus: [
      {
        id: "usersAccess",
        icon: ShieldCheckIcon,
        items: [
          {
            id: "users",
            href: "/app/admin/users",
            permission: "users:read",
          },
          {
            id: "roles",
            href: "/app/admin/roles",
            permission: "roles:read",
            module: "custom_roles",
          },
          {
            id: "auditLog",
            href: "/app/admin/audit-log",
            permission: "audit:read",
          },
        ],
      },
      {
        id: "settings",
        icon: SettingsIcon,
        items: [
          {
            id: "schoolSettings",
            href: "/app/settings",
            permission: "settings:read",
          },
          {
            id: "homePage",
            href: "/app/settings/home-page",
            permission: "settings:read",
          },
          {
            id: "domains",
            href: "/app/settings/domains",
            permission: "domains:read",
            module: "custom_domain",
          },
          {
            // `POST /settings/export` is for school admins only.
            id: "dataExport",
            href: "/app/settings/export",
            adminOnly: true,
          },
        ],
      },
    ],
  },
]

/** Pages of the shell that aren't in the sidebar, for breadcrumbs. */
export const EXTRA_PAGES: { id: NavLabel; href: string }[] = [
  { id: "account", href: "/app/account" },
]
