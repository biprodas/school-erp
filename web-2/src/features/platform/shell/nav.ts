import {
  BuildingIcon,
  HistoryIcon,
  PackageIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"

import type { PlatformPermission } from "../access/permissions"

export interface ConsoleArea {
  id: "schools" | "plans" | "users" | "audit"
  href: string
  icon: LucideIcon
  permission: PlatformPermission
}

/** The console's pages, shown to those who may open them. */
export const CONSOLE_AREAS: readonly ConsoleArea[] = [
  {
    id: "schools",
    href: "/schools",
    icon: BuildingIcon,
    permission: "organizations:read",
  },
  { id: "plans", href: "/plans", icon: PackageIcon, permission: "plans:read" },
  {
    id: "users",
    href: "/users",
    icon: UsersIcon,
    permission: "platform_users:read",
  },
  {
    id: "audit",
    href: "/audit-log",
    icon: HistoryIcon,
    permission: "audit:read",
  },
]
