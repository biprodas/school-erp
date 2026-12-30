"use client"

import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ClockIcon,
  PlaneIcon,
  UsersIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"

import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import type { CountsAs } from "~/features/portal/api"

// What the portal's pages share: how a day's status looks, and what shows
// when there is no child or the load failed.

export const STATUS_ICONS: Record<CountsAs, React.ReactNode> = {
  present: <CircleCheckIcon />,
  absent: <CircleXIcon />,
  late: <ClockIcon />,
  leave: <PlaneIcon />,
  half_day: <CircleDashedIcon />,
}

export function NoChildren() {
  const t = useTranslations("portal")
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UsersIcon />
        </EmptyMedia>
        <EmptyTitle>
          <h1 className="font-display text-xl font-semibold">
            {t("noChildrenTitle")}
          </h1>
        </EmptyTitle>
        <EmptyDescription>{t("noChildrenBody")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

export function LoadFailed({ retry }: { retry: () => unknown }) {
  const t = useTranslations("portal")
  return (
    <Alert variant="destructive" role="alert">
      <CircleAlertIcon />
      <AlertDescription className="flex flex-col items-start gap-2">
        {t("loadFailed")}
        <Button variant="outline" size="sm" onClick={() => void retry()}>
          {t("retry")}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
