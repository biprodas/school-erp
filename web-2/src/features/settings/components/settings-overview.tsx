"use client"

import {
  BellIcon,
  BuildingIcon,
  CalendarCheckIcon,
  ChevronRightIcon,
  CoinsIcon,
  GlobeIcon,
  GraduationCapIcon,
  HashIcon,
  LanguagesIcon,
  LinkIcon,
  LockIcon,
  UsersIcon,
} from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"

import { appConfig } from "~/config/app-config"
import { can } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"
import { dateOptionsFor, formatDate } from "~/lib/format"

import type { SchoolSettings } from "../api"
import { exampleNumber } from "../numbering"
import { useIdleText } from "../use-idle-text"
import { useSchoolFormat } from "../use-school-format"
import { useSchoolToday } from "../use-school-today"
import { CHANNELS, EVENTS, portalValues } from "../workflow-forms"
import { SettingsSection } from "./settings-parts"

/** `/app/settings`: every page of the school settings and what it holds now. */
export function SettingsOverview() {
  return <SettingsSection>{(s) => <Sections settings={s} />}</SettingsSection>
}

function Sections({ settings: s }: { settings: SchoolSettings }) {
  const t = useTranslations("settings")
  const td = useTranslations("portal.attendance.weekdays")
  const today = useSchoolToday()
  const f = useSchoolFormat()
  const idleText = useIdleText()
  const seesFees = can(usePermissions(), "fees:read")
  const options = dateOptionsFor(useLocale())

  const sections = [
    {
      href: "/app/settings/profile",
      icon: BuildingIcon,
      title: t("profile.title"),
      now: [s.organization.name, s.profile.address.district, s.profile.phone],
    },
    {
      href: "/app/settings/locale",
      icon: LanguagesIcon,
      title: t("locale.title"),
      now: [
        formatDate(today, { ...options, format: s.locale.dateFormat }),
        s.locale.weekendDays.length
          ? t("locale.weekendNow", {
              days: s.locale.weekendDays.map((day) => td(day)).join(", "),
            })
          : t("locale.noWeekend"),
      ],
    },
    {
      href: "/app/settings/numbering",
      icon: HashIcon,
      title: t("numbering.title"),
      now: [
        exampleNumber(s.numbering.studentId, today),
        exampleNumber(s.numbering.receipt, today),
      ],
    },
    {
      href: "/app/settings/attendance",
      icon: CalendarCheckIcon,
      title: t("attendance.title"),
      now: [
        t(`attendance.modes.${s.attendance.mode}`),
        t("attendance.lockNow", {
          count: s.attendance.lockAfterDays,
          shown: f.number(s.attendance.lockAfterDays),
        }),
      ],
    },
    {
      href: "/app/settings/results",
      icon: GraduationCapIcon,
      title: t("results.title"),
      now: [t(s.results.verifyStep ? "results.verified" : "results.direct")],
    },
    ...(seesFees
      ? [
          {
            href: "/app/fees/setup?tab=billing",
            icon: CoinsIcon,
            title: t("fees.title"),
            now: [
              t("fees.now", {
                billing: f.number(s.fees.billingDay),
                due: f.number(s.fees.dueDay),
              }),
            ],
          },
        ]
      : []),
    {
      href: "/app/settings/portal",
      icon: UsersIcon,
      title: t("portal.title"),
      now: [
        t(`portal.now.${portalValues(s.portal).access}`, {
          level: f.number(s.portal.studentMinLevel),
          count: s.portal.studentClassIds.length,
          shown: f.number(s.portal.studentClassIds.length),
        }),
      ],
    },
    {
      href: "/app/settings/notifications",
      icon: BellIcon,
      title: t("notifications.title"),
      now: CHANNELS.map((channel) => {
        const on = EVENTS.filter((e) => s.notifications.events[e][channel])
        return `${t(`notifications.channels.${channel}`)}: ${t("notifications.on", { on: f.number(on.length), all: f.number(EVENTS.length) })}`
      }),
    },
    {
      href: "/app/settings/security",
      icon: LockIcon,
      title: t("security.title"),
      now: [
        t("security.now", { when: idleText(s.security.sessionIdleMinutes) }),
      ],
    },
    {
      href: "/app/settings/address",
      icon: LinkIcon,
      title: t("address.title"),
      now: [`${s.organization.slug}.${appConfig.rootDomain}`],
    },
    {
      href: "/app/settings/home-page",
      icon: GlobeIcon,
      title: t("homePage.title"),
      now: [t(s.profile.homePage.enabled ? "homePageOn" : "homePageOff")],
    },
  ]

  return (
    <ul className="flex max-w-3xl flex-col divide-y overflow-hidden rounded-xl border bg-card">
      {sections.map(({ href, icon: Icon, title, now }) => (
        <li key={href}>
          <Link
            href={href}
            className="flex items-center gap-4 p-4 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset"
          >
            <Icon aria-hidden className="size-5 shrink-0 text-primary" />
            <span className="flex min-w-0 grow flex-col gap-0.5">
              <span className="font-medium">{title}</span>
              <span className="text-sm wrap-anywhere text-muted-foreground">
                {now.filter(Boolean).join(" · ")}
              </span>
            </span>
            <ChevronRightIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
