import {
  CalendarCheckIcon,
  HouseIcon,
  MegaphoneIcon,
  ReceiptTextIcon,
  TrophyIcon,
  type LucideIcon,
} from "lucide-react"

import type messages from "../../../messages/en.json"

export type PortalNavLabel = keyof (typeof messages)["portal"]["nav"]

export interface PortalNavItem {
  id: PortalNavLabel
  href: string
  icon: LucideIcon
}

/**
 * The portal's sections (bottom navigation on phones, tabs above). One
 * without a page of its own yet shows "Coming soon".
 */
export const PORTAL_NAV: PortalNavItem[] = [
  { id: "home", href: "/student", icon: HouseIcon },
  { id: "attendance", href: "/student/attendance", icon: CalendarCheckIcon },
  { id: "results", href: "/student/results", icon: TrophyIcon },
  { id: "fees", href: "/student/fees", icon: ReceiptTextIcon },
  { id: "notices", href: "/student/notices", icon: MegaphoneIcon },
]

/** The nav item a path belongs to (Home only for `/student` itself). */
export const activePortalItem = (pathname: string) =>
  PORTAL_NAV.find((item) =>
    item.href === "/student"
      ? pathname === "/student"
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  ) ?? null

/** `href` with the selected child kept (`?child=`), unless it names one. */
export function withChild(href: string, childId: string | null): string {
  const [path, query] = href.split("?")
  const params = new URLSearchParams(query)
  if (!childId || params.has("child")) return href
  params.set("child", childId)
  return `${path}?${params.toString()}`
}
