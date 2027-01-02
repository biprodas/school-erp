import type { ReactNode } from "react"

import { renderApp } from "~/test/api"

import { PLATFORM_PERMISSIONS } from "./access/permissions"
import { PlatformAccessProvider } from "./access/platform-access"

export const SUPER_ADMIN = [...PLATFORM_PERMISSIONS]
export const SUPPORT = [
  "console:access",
  "organizations:read",
  "organizations:support",
  "plans:read",
  "audit:read",
]

/** Renders a console page for someone holding `permissions`; for tests. */
export const renderConsole = (
  node: ReactNode,
  permissions: readonly string[] = SUPER_ADMIN,
  searchParams = ""
) =>
  renderApp(
    <PlatformAccessProvider userId="me" permissions={permissions}>
      {node}
    </PlatformAccessProvider>,
    searchParams
  )
