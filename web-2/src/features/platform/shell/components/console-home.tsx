"use client"

import { ListChecksIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { usePlatformCan } from "../../access/platform-access"
import { QueueBoardButton } from "../../queues/queue-board-button"
import { CONSOLE_AREAS } from "../nav"

/** The console's home: the pages this person may open, and the job queues. */
export function ConsoleHome({ apiOrigin }: { apiOrigin: string }) {
  const t = useTranslations("admin")
  const can = usePlatformCan()
  const icon =
    "flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4.5"

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {CONSOLE_AREAS.filter((area) => can(area.permission)).map(
        ({ id, href, icon: Icon }) => (
          <li key={id}>
            <Link
              href={href}
              className="flex h-full items-start gap-3 rounded-xl border bg-card p-4 outline-none hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className={icon}>
                <Icon aria-hidden />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium">
                  {t(`home.areas.${id}.title`)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t(`home.areas.${id}.body`)}
                </span>
              </span>
            </Link>
          </li>
        )
      )}
      {can("queues:manage") && (
        <li className="flex items-start gap-3 rounded-xl border bg-card p-4">
          <span className={icon}>
            <ListChecksIcon aria-hidden />
          </span>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-base font-medium">{t("queues.title")}</h2>
              <p className="text-sm text-muted-foreground">
                {t("queues.body")}
              </p>
            </div>
            <QueueBoardButton apiOrigin={apiOrigin} />
          </div>
        </li>
      )}
    </ul>
  )
}
