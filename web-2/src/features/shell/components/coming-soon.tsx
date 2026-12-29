import { ConstructionIcon } from "lucide-react"
import Link from "next/link"
import { getTranslations } from "next-intl/server"

import { buttonVariants } from "~/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import type { NavLabel } from "~/features/shell/nav/config"

/** A sidebar screen that isn't built yet, titled from its nav label. */
export async function ComingSoon({ label }: { label: NavLabel }) {
  const t = await getTranslations("nav.labels")
  const ts = await getTranslations("shell.comingSoon")

  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ConstructionIcon />
        </EmptyMedia>
        <EmptyTitle>
          <h1 className="font-display text-2xl font-semibold">{t(label)}</h1>
        </EmptyTitle>
        <EmptyDescription>{ts("body")}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href="/app" className={buttonVariants({ variant: "outline" })}>
          {ts("back")}
        </Link>
      </EmptyContent>
    </Empty>
  )
}
