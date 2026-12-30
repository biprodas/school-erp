"use client"

import { useQuery } from "@tanstack/react-query"
import { CalendarCheckIcon, PinIcon, PlaneIcon, WalletIcon } from "lucide-react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"

import {
  childDashboardQuery,
  childName,
  type ChildDashboard,
} from "~/features/portal/api"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Skeleton } from "~/components/ui/skeleton"
import { StatGrid, StatTile } from "~/features/dashboard/components/stat-tile"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { cn } from "~/lib/utils"

import { withChild } from "../portal-nav"
import { useSelectedChild } from "../use-selected-child"
import { LoadFailed, NoChildren, STATUS_ICONS } from "./portal-states"

/**
 * `/student`: the selected child's day at a glance (`GET
 * /portal/children/:id/dashboard`): today's attendance, the session so
 * far, dues, upcoming exams and the latest notices.
 */
export function ChildHome() {
  const { children, child } = useSelectedChild()

  if (children.isPending) return <HomeSkeleton />
  if (children.isError) return <LoadFailed retry={children.refetch} />
  if (!child) return <NoChildren />
  // Keyed: another child starts from their own loading state.
  return <ChildSummary key={child.studentId} studentId={child.studentId} />
}

function ChildSummary({ studentId }: { studentId: string }) {
  const dashboard = useQuery(childDashboardQuery(studentId))
  if (dashboard.isPending) return <HomeSkeleton />
  if (dashboard.isError) return <LoadFailed retry={dashboard.refetch} />
  return <Summary data={dashboard.data} />
}

function Summary({ data }: { data: ChildDashboard }) {
  const t = useTranslations("portal.home")
  const locale = useLocale()
  const f = useSchoolFormat()
  const { child, attendance, dues } = data
  const today = attendance.today
  const session = attendance.session

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {childName(child, locale)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {[
            t("admissionNumber", { number: child.admissionNumber }),
            child.enrollment?.rollNo &&
              t("roll", { roll: child.enrollment.rollNo }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {child.enrollment && (
          <Link
            href={withChild("/student/attendance/leave", child.studentId)}
            className={buttonVariants({
              variant: "outline",
              className: "mt-2 self-start",
            })}
          >
            <PlaneIcon data-icon="inline-start" />
            {t("leave")}
          </Link>
        )}
      </header>

      <StatGrid>
        <StatTile
          label={t("today")}
          icon={today ? STATUS_ICONS[today.countsAs] : <CalendarCheckIcon />}
          value={
            today
              ? locale === "bn"
                ? today.labelBn
                : today.label
              : t("notTaken")
          }
          hint={today ? undefined : t("notTakenHint")}
        />
        <StatTile
          label={t("sessionAttendance")}
          icon={<CalendarCheckIcon />}
          value={
            session?.percentage != null
              ? f.percent(session.percentage)
              : t("noRecords")
          }
          hint={
            session && session.days > 0
              ? t("daysPresent", {
                  count: session.days,
                  present: f.number(session.present + session.late),
                  days: f.number(session.days),
                })
              : undefined
          }
        />
        <StatTile
          label={t("dues")}
          icon={<WalletIcon />}
          value={
            dues.outstanding > 0 ? f.moneyShort(dues.outstanding) : t("noDues")
          }
          hint={
            dues.nextDueDate && dues.nextDueAmount > 0
              ? t("nextDue", {
                  amount: f.moneyShort(dues.nextDueAmount),
                  date: f.date(dues.nextDueDate),
                })
              : undefined
          }
        />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              <h2>{t("examsTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("examsDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            {data.upcomingExams.length ? (
              <ul className="flex flex-col divide-y">
                {data.upcomingExams.map((exam) => (
                  <li
                    key={exam.id}
                    className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="font-medium">{exam.name}</span>
                    {exam.startDate && (
                      <span className="text-sm text-muted-foreground">
                        {exam.endDate && exam.endDate !== exam.startDate
                          ? t("dateRange", {
                              start: f.date(exam.startDate),
                              end: f.date(exam.endDate),
                            })
                          : f.date(exam.startDate)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noExams")}</p>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              <h2>{t("noticesTitle")}</h2>
            </CardTitle>
            <CardDescription>{t("noticesDescription")}</CardDescription>
            {data.notices.length > 0 && (
              <CardAction>
                <Link
                  href={withChild("/student/notices", child.studentId)}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  {t("allNotices")}
                </Link>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {data.notices.length ? (
              <ul className="flex flex-col divide-y">
                {data.notices.map((notice) => (
                  <li
                    key={notice.id}
                    className="relative flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      {/* The whole row opens it: the link covers the row. */}
                      <Link
                        href={withChild(
                          `/student/notices?notice=${notice.id}`,
                          child.studentId
                        )}
                        prefetch={false}
                        className={cn(
                          "min-w-0 rounded-md break-words outline-none after:absolute after:inset-0 hover:underline focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/50",
                          !notice.read && "font-semibold"
                        )}
                      >
                        {notice.title}
                        {!notice.read && (
                          <span className="sr-only"> {t("unread")}</span>
                        )}
                      </Link>
                      {notice.pinned && (
                        <Badge variant="secondary">
                          <PinIcon aria-hidden />
                          {t("pinned")}
                        </Badge>
                      )}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {notice.body}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {f.date(notice.publishAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("noNotices")}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  )
}
