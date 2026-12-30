"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CircleAlertIcon, GlobeIcon, PlusIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import type { DomainDto } from "~/api/generated/model"
import {
  organizationDomainAdd,
  organizationDomainRemove,
  organizationDomainSetPrimary,
  organizationDomainUnsetPrimary,
  useOrganizationDomainFindAll,
} from "~/api/generated/tenant-domains"
import { ConfirmDialog } from "~/components/confirm-dialog"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { NoAccess } from "~/components/no-access"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { FieldDescription } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { can } from "~/features/access/permissions"
import { useHasModule } from "~/features/access/module-gate"
import { usePermissions } from "~/features/access/use-permissions"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"

import { domainSchema, domainState } from "../domain"
import { DomainCard } from "./domain-card"

const DOMAINS = "/api/domains"
/** The backend checks waiting domains itself every five minutes. */
const WAITING_REFETCH_MS = 60_000

type Asking = { what: "main" | "notMain" | "remove"; domain: DomainDto }

const CHANGES = {
  main: organizationDomainSetPrimary,
  notMain: organizationDomainUnsetPrimary,
  remove: organizationDomainRemove,
} satisfies Record<Asking["what"], (id: string) => Promise<unknown>>

/**
 * `/app/settings/domains` (PRD 6.24): the school's own domains, the DNS
 * records each needs, and which one is the main address. A plan without
 * custom domains can still see and remove those it already has.
 */
export function DomainsBoard() {
  const t = useTranslations("domains")
  const ta = useTranslations("apiErrors")
  const queryClient = useQueryClient()
  const permissions = usePermissions()
  const inPlan = useHasModule("custom_domain")
  const mayManage = can(permissions, "domains:manage")
  const mayRead = can(permissions, "domains:read")
  const domains = useOrganizationDomainFindAll({
    query: {
      enabled: mayRead,
      refetchInterval: ({ state }) =>
        state.data?.some((d) => domainState(d) === "waiting")
          ? WAITING_REFETCH_MS
          : false,
    },
  })
  const [asking, setAsking] = useState<Asking | null>(null)
  const [open, setOpen] = useState(false)
  const reload = () => invalidateApi(queryClient, DOMAINS)

  const change = useMutation({
    mutationFn: ({ what, domain }: Asking): Promise<unknown> =>
      CHANGES[what](domain.id),
    onSuccess: async (_, { what }) => {
      await reload()
      setOpen(false)
      toast.add({ title: t(`${what}.done`), type: "success", timeout: 4000 })
    },
  })
  const ask = (what: Asking["what"], domain: DomainDto) => {
    change.reset()
    setAsking({ what, domain })
    setOpen(true)
  }

  if (domains.isError) {
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlertIcon />
        <AlertDescription className="flex flex-col items-start gap-2">
          {t("loadFailed")}
          <Button variant="outline" size="sm" onClick={() => domains.refetch()}>
            {t("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (!domains.data || inPlan === undefined) {
    return <Skeleton className="h-48 rounded-xl" />
  }
  if (!inPlan && domains.data.length === 0) return <NoAccess reason="plan" />

  const mayAdd = mayManage && inPlan
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {!inPlan && (
        <Alert>
          <CircleAlertIcon />
          <AlertDescription>{t("notInPlan")}</AlertDescription>
        </Alert>
      )}
      {mayAdd && <AddDomain onAdded={reload} />}
      {domains.data.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GlobeIcon />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyDescription")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul aria-label={t("title")} className="flex flex-col gap-4">
          {domains.data.map((domain) => (
            <li key={domain.id}>
              <DomainCard
                domain={domain}
                mayManage={mayManage}
                inPlan={inPlan}
                onChecked={reload}
                onAsk={(what) => ask(what, domain)}
              />
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={t(`${asking.what}.askTitle`, {
            domain: asking.domain.hostname,
          })}
          description={t(`${asking.what}.ask`)}
          confirmLabel={t(`${asking.what}.action`)}
          destructive={asking.what === "remove"}
          pending={change.isPending}
          error={change.error ? ta(apiErrorMessage(change.error)) : null}
          onConfirm={() => change.mutate(asking)}
        />
      )}
    </div>
  )
}

function AddDomain({ onAdded }: { onAdded: () => Promise<void> }) {
  const t = useTranslations("domains")
  const form = useMutationForm({
    schema: domainSchema,
    defaultValues: { hostname: "" },
    mode: "onSubmit",
    submit: organizationDomainAdd,
    messages: {
      DOMAIN_RESERVED: t("errors.reserved"),
      DOMAIN_IS_APEX: t("errors.apex"),
      DOMAIN_LIMIT_REACHED: t("errors.limit"),
      DOMAIN_EXISTS: t("errors.exists"),
      DOMAIN_TAKEN: t("errors.taken"),
    },
    onSuccess: async () => {
      form.discard({ hostname: "" })
      await onAdded()
      toast.add({ title: t("added"), type: "success", timeout: 4000 })
    },
  })
  const error = form.errorOf("hostname") ?? form.rootError ?? undefined

  return (
    <form
      onSubmit={form.onSubmit}
      noValidate
      aria-label={t("add")}
      className="flex flex-col gap-2"
    >
      <FormField id="domain-hostname" label={t("hostname")} error={error}>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="domain-hostname"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t("placeholder")}
            {...form.form.register("hostname")}
            {...ariaFor("domain-hostname", error)}
          />
          <Button type="submit" disabled={form.pending}>
            <PlusIcon />
            {t("add")}
          </Button>
        </div>
      </FormField>
      <FieldDescription>{t("hostnameHint")}</FieldDescription>
    </form>
  )
}
