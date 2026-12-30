"use client"

import { useMutation } from "@tanstack/react-query"
import {
  CheckIcon,
  CircleCheckIcon,
  CircleXIcon,
  CopyIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { DnsRecordDto, DomainDto } from "~/api/generated/model"
import { organizationDomainVerify } from "~/api/generated/tenant-domains"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { domainState, stopsAt } from "../domain"

const TONES = {
  waiting: "outline",
  working: "default",
  failing: "destructive",
  stopped: "destructive",
} as const

/** One domain: how it is doing, the records it needs, and its actions. */
export function DomainCard({
  domain,
  mayManage,
  inPlan,
  onChecked,
  onAsk,
}: {
  domain: DomainDto
  mayManage: boolean
  inPlan: boolean
  onChecked: () => Promise<void>
  onAsk: (what: "main" | "notMain" | "remove") => void
}) {
  const t = useTranslations("domains")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const state = domainState(domain)
  const works = state === "working" || state === "failing"
  const check = useMutation({
    mutationFn: () => organizationDomainVerify(domain.id),
    onSuccess: onChecked,
  })
  const found = check.data?.check

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 wrap-anywhere">{domain.hostname}</h2>
          <Badge variant={TONES[state]}>{t(`states.${state}`)}</Badge>
          {domain.isPrimary && <Badge variant="secondary">{t("isMain")}</Badge>}
        </CardTitle>
        <CardDescription>
          {state === "failing" && domain.dnsFailingSince
            ? t("hints.failing", {
                since: f.dateTime(domain.dnsFailingSince),
                until: f.dateTime(stopsAt(domain.dnsFailingSince)),
              })
            : t(`hints.${state}`)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {state !== "working" && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {domain.dnsRecords.map((record) => (
              <DnsRecord
                key={record.type}
                record={record}
                found={
                  found && (record.type === "CNAME" ? found.cname : found.txt)
                }
              />
            ))}
          </ul>
        )}
        {state !== "working" && domain.lastCheckedAt && (
          <p className="text-sm text-muted-foreground">
            {t("lastChecked", { when: f.dateTime(domain.lastCheckedAt) })}
          </p>
        )}
        <p role="status" className="text-sm empty:hidden">
          {check.error
            ? ta(apiErrorMessage(check.error))
            : found && !(found.cname && found.txt)
              ? t("notFoundYet")
              : null}
        </p>
        <div className="flex flex-wrap gap-2">
          {works && (
            <Button
              variant="outline"
              size="sm"
              render={
                <a
                  href={`https://${domain.hostname}/login`}
                  target="_blank"
                  rel="noreferrer"
                />
              }
              nativeButton={false}
              aria-label={t("openLabel", { domain: domain.hostname })}
            >
              <ExternalLinkIcon />
              {t("open")}
            </Button>
          )}
          {mayManage && inPlan && state !== "working" && (
            <Button
              size="sm"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              <RefreshCwIcon />
              {t(check.isPending ? "checking" : "check")}
            </Button>
          )}
          {mayManage && inPlan && state === "working" && !domain.isPrimary && (
            <Button size="sm" onClick={() => onAsk("main")}>
              {t("main.action")}
            </Button>
          )}
          {mayManage && domain.isPrimary && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onAsk("notMain")}
            >
              {t("notMain.action")}
            </Button>
          )}
          {mayManage && (
            <Button
              variant="outline"
              size="sm"
              aria-label={t("remove.label", { domain: domain.hostname })}
              onClick={() => onAsk("remove")}
            >
              {t("remove.action")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/** A record to create, with its name and value ready to copy. */
function DnsRecord({
  record,
  found,
}: {
  record: DnsRecordDto
  found: boolean | undefined
}) {
  const t = useTranslations("domains")
  return (
    <li className="flex flex-col gap-2 p-3 text-sm">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {t("record", { type: record.type })}
        </span>
        {found !== undefined && (
          <span
            className={
              found
                ? "flex items-center gap-1 text-primary"
                : "flex items-center gap-1 text-destructive"
            }
          >
            {found ? (
              <CircleCheckIcon className="size-4" aria-hidden />
            ) : (
              <CircleXIcon className="size-4" aria-hidden />
            )}
            {t(found ? "found" : "missing")}
          </span>
        )}
      </span>
      <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1">
        {(["name", "value"] as const).map((part) => (
          <div key={part} className="contents">
            <dt className="text-muted-foreground">{t(part)}</dt>
            <dd className="font-mono text-xs wrap-anywhere">{record[part]}</dd>
            <dd>
              <CopyButton
                text={record[part]}
                label={t("copyLabel", { part: t(part), type: record.type })}
              />
            </dd>
          </div>
        ))}
      </dl>
    </li>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const t = useTranslations("domains")
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={copied ? t("copied") : label}
      onClick={() =>
        void navigator.clipboard
          ?.writeText(text)
          .then(() => setCopied(true))
          .catch(() => undefined)
      }
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}
