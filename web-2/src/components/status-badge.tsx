"use client"

import { useTranslations } from "next-intl"

import { Badge } from "~/components/ui/badge"

/**
 * Workflow states across modules, with one look each: waiting ones
 * outlined, moving ones muted, done ones filled, failed ones red. Labels
 * are under `status` in the message catalogs.
 */
const TONES = {
  draft: "outline",
  queued: "outline",
  pending: "outline",
  inactive: "outline",
  submitted: "secondary",
  verified: "secondary",
  running: "secondary",
  partial: "secondary",
  open: "default",
  approved: "default",
  published: "default",
  active: "default",
  succeeded: "default",
  paid: "default",
  cancelled: "destructive",
  rejected: "destructive",
  failed: "destructive",
  overdue: "destructive",
} as const

export type Status = keyof typeof TONES

export const isStatus = (value: string): value is Status => value in TONES

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("status")
  return <Badge variant={TONES[status]}>{t(status)}</Badge>
}
