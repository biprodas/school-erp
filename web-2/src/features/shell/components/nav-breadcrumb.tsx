"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { Fragment } from "react"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "~/components/ui/breadcrumb"
import { navTrail, type Crumb } from "~/features/shell/nav/nav"
import { useRecordLabel } from "~/features/shell/record-crumb"
import { useLeaveGuard } from "~/components/forms/unsaved-changes"

/**
 * Where the page sits: Dashboard › menu › page, from the nav labels. On
 * phones only the page itself is shown.
 */
export function NavBreadcrumb() {
  const t = useTranslations("nav.labels")
  const guard = useLeaveGuard()
  const pathname = usePathname()
  const trail = navTrail(pathname)
  const navCrumbs: Crumb[] =
    trail[0]?.id === "dashboard"
      ? trail
      : [{ id: "dashboard", href: "/dashboard" }, ...trail]
  // A detail page below a nav page adds its record: Students › Rafiq Ahmed.
  const record = useRecordLabel(pathname)
  const below = record && navCrumbs.at(-1)?.href !== pathname
  const crumbs: { key: string; label: string; href: string | null }[] = [
    ...navCrumbs.map((crumb) => ({
      key: crumb.id,
      label: t(crumb.id),
      href: crumb.href,
    })),
    ...(below ? [{ key: "record", label: record, href: null }] : []),
  ]

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1
          return (
            <Fragment key={`${crumb.key}-${index}`}>
              {index > 0 && <BreadcrumbSeparator className="hidden md:block" />}
              <BreadcrumbItem
                className={last ? "min-w-0" : "hidden md:inline-flex"}
              >
                {last ? (
                  <BreadcrumbPage className="truncate">
                    {crumb.label}
                  </BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink
                    render={
                      <Link
                        href={crumb.href}
                        onNavigate={(e) => guard(e, crumb.href ?? "/dashboard")}
                      />
                    }
                  >
                    {crumb.label}
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
