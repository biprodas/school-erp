"use client"

import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"

import { NoAccess } from "~/components/no-access"
import { meQuery } from "~/features/auth/api"

import type { PlanModule } from "./plan-modules"

/**
 * Whether the school's plan includes `module`. Undefined until the
 * account has loaded, so callers neither flash nor hide too early.
 */
export function useHasModule(module: PlanModule): boolean | undefined {
  const { data } = useQuery({
    ...meQuery(),
    select: (me) => me.plan.modules.includes(module),
  })
  return data
}

/**
 * Shows `children` when the plan includes `module`, else a note that it
 * doesn't, instead of calling endpoints that answer `MODULE_NOT_IN_PLAN`.
 * The backend checks every request itself.
 */
export function ModuleGate({
  module,
  children,
}: {
  module: PlanModule
  children: ReactNode
}) {
  const has = useHasModule(module)
  if (has === undefined) return null
  return has ? children : <NoAccess reason="plan" />
}
