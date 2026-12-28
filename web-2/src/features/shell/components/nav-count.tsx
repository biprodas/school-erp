"use client"

import { useTranslations } from "next-intl"

import { useFeeApprovalPending } from "~/api/generated/tenant-fees"
import { Badge } from "~/components/ui/badge"
import type { NavCount as NavCountId } from "~/features/shell/nav/config"

/** How often the sidebar asks again (the API caches nothing here). */
const REFRESH_MS = 60_000

/** How many things wait for each count. */
function useNavCount(id: NavCountId): number {
  const pending = useFeeApprovalPending({
    query: { refetchInterval: REFRESH_MS, enabled: id === "feeApprovals" },
  }).data
  return pending ? pending.adjustments + pending.discounts : 0
}

/**
 * The number of things waiting behind a sidebar item, e.g. requests to
 * approve. Rendered only for items the member may open, so only they
 * ask for it; nothing shows at zero.
 */
export function NavCount({ id }: { id: NavCountId }) {
  const t = useTranslations("nav.counts")
  const count = useNavCount(id)
  if (count === 0) return null
  return (
    <Badge className="ml-auto tabular-nums">
      {count}
      <span className="sr-only">{t(id, { count })}</span>
    </Badge>
  )
}
