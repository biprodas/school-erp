"use client"

import { KeyRoundIcon, LogOutIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { BrandMark } from "~/components/brand/brand-mark"
import { LanguageSwitch } from "~/components/common/language-switch"
import { UnsavedChangesDialog } from "~/components/forms/unsaved-changes-dialog"
import { ThemeToggle } from "~/components/common/theme-toggle"
import { InitialsAvatar } from "~/components/common/initials-avatar"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { BRAND } from "~/config/brand-config"
import { signOut } from "~/features/auth/sign-out"
import type { SessionUser } from "~/lib/auth/types"

import { STAFF_ROLES } from "../../access/permissions"
import { PlatformAccessProvider } from "../../access/platform-access"
import { ConsoleNav } from "./console-nav"

/**
 * The platform console around every admin page: the brand, language, theme
 * and account menu, then the pages this person may open.
 */
export function AdminShell({
  user,
  children,
}: {
  user: SessionUser
  children: React.ReactNode
}) {
  const t = useTranslations("admin")
  return (
    <PlatformAccessProvider
      userId={user.id}
      permissions={user.permissions ?? []}
    >
      <div className="flex min-h-svh flex-col bg-muted/40">
        <header className="sticky top-0 z-10 border-b bg-background">
          <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5">
            <BrandMark className="size-7" />
            <span className="min-w-0 flex-1 truncate font-semibold">
              {t("title", { brand: BRAND.name })}
            </span>
            <LanguageSwitch />
            <ThemeToggle />
            <AdminMenu user={user} />
          </div>
          <ConsoleNav />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
        <UnsavedChangesDialog />
      </div>
    </PlatformAccessProvider>
  )
}

function AdminMenu({ user }: { user: SessionUser }) {
  const t = useTranslations("admin.menu")
  const [signingOut, setSigningOut] = useState(false)
  const name = user.name ?? user.email ?? user.phone ?? ""
  const contact = user.email ?? user.phone
  const role = STAFF_ROLES.find((r) => r === user.platformRole)

  function leave(everywhere: boolean) {
    setSigningOut(true)
    void signOut({ everywhere })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={t("label", { name })}
          />
        }
      >
        <InitialsAvatar name={name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5 text-foreground">
            <span className="truncate text-sm font-medium">{name}</span>
            {contact && contact !== name && (
              <span className="truncate text-xs font-normal text-muted-foreground">
                {contact}
              </span>
            )}
            {role && (
              <span className="truncate text-xs font-normal text-muted-foreground">
                {t("role", { role: t(`roles.${role}`) })}
              </span>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem render={<Link href="/change-password" />}>
            <KeyRoundIcon />
            {t("changePassword")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={signingOut} onClick={() => leave(false)}>
            <LogOutIcon />
            {t("signOut")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={signingOut}
            onClick={() => leave(true)}
          >
            <LogOutIcon />
            {t("signOutEverywhere")}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
