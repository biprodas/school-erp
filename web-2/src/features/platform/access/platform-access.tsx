"use client"

import { LockIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { createContext, useContext, type ReactNode } from "react"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"

import type { PlatformPermission } from "./permissions"

interface PlatformAccess {
  userId: string | null
  permissions: readonly string[]
}

const Access = createContext<PlatformAccess>({ userId: null, permissions: [] })

/**
 * The signed-in person and their platform permissions, from the session.
 * For hiding only: the backend checks every request. A changed role ends
 * the session, so these can't go stale.
 */
export function PlatformAccessProvider({
  userId,
  permissions,
  children,
}: PlatformAccess & { children: ReactNode }) {
  return <Access value={{ userId, permissions }}>{children}</Access>
}

/** Whether the signed-in person holds a permission. */
export function usePlatformCan() {
  const { permissions } = useContext(Access)
  return (permission: PlatformPermission) => permissions.includes(permission)
}

export const usePlatformUserId = () => useContext(Access).userId

/** A console page's content, or why it is closed (`permission` missing). */
export function PlatformGate({
  permission,
  children,
}: {
  permission: PlatformPermission
  children: ReactNode
}) {
  const t = useTranslations("admin.access")
  if (usePlatformCan()(permission)) return children
  return (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <LockIcon />
        </EmptyMedia>
        <EmptyTitle>{t("title")}</EmptyTitle>
        <EmptyDescription>{t("hint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
