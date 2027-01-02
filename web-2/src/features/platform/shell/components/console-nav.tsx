"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"

import { useLeaveGuard } from "~/components/forms/unsaved-changes"
import { cn } from "~/lib/utils"

import { usePlatformCan } from "../../access/platform-access"
import { CONSOLE_AREAS } from "../nav"

/** The console's pages under the header; it scrolls sideways on phones. */
export function ConsoleNav() {
  const t = useTranslations("admin")
  const can = usePlatformCan()
  const guard = useLeaveGuard()
  const pathname = usePathname()
  const links = [
    { href: "/", label: t("nav.home") },
    ...CONSOLE_AREAS.filter((area) => can(area.permission)).map((area) => ({
      href: area.href,
      label: t(`home.areas.${area.id}.title`),
    })),
  ]

  return (
    <nav
      aria-label={t("nav.label")}
      className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3"
    >
      {links.map(({ href, label }) => {
        const active =
          href === "/"
            ? pathname === "/"
            : pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onNavigate={(event) => guard(event, href)}
            className={cn(
              "shrink-0 rounded-t-md border-b-2 border-transparent px-2.5 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
              active && "border-primary text-foreground"
            )}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
