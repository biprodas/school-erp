"use client"

import { keepPreviousData, useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { Controller } from "react-hook-form"

import type {
  OrganizationMemberDto,
  OrganizationOverviewDto,
} from "~/api/generated/model"
import {
  organizationReissueOwnerActivation,
  organizationTransferOwnership,
  useOrganizationFindMembers,
} from "~/api/generated/platform-organizations"
import { EntityPicker } from "~/components/entity-picker"
import { FormField } from "~/components/forms/form-field"
import { FormSelect } from "~/components/forms/form-select"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { NativeSelectOption } from "~/components/ui/native-select"
import { toast } from "~/components/ui/toast"
import { appConfig } from "~/config/app-config"
import { useDebouncedValue } from "~/hooks/use-debounced-value"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { urlOnHost } from "~/lib/tenancy/hosts"

import { usePlatformCan } from "../../access/platform-access"
import { OLD_OWNER, transferSchema, type TransferForm } from "../schemas"
import { useSchoolSaved, type SchoolSheetProps } from "./plan-sheets"
import { Section } from "./section"

/**
 * Who owns the school. An owner who hasn't activated their account can be
 * sent the link again; only staff who manage schools ever see the link
 * itself, and only when there is no email address to send it to.
 */
export function OwnerCard({ school }: { school: OrganizationOverviewDto }) {
  const t = useTranslations("admin.schools.owner")
  const ta = useTranslations("apiErrors")
  const can = usePlatformCan()
  const [transferring, setTransferring] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const { owner } = school
  const manages = can("organizations:manage")
  const canResend =
    owner?.status === "pending" &&
    (manages || (can("organizations:support") && owner.email !== null))

  const resend = useMutation({
    mutationFn: () => organizationReissueOwnerActivation(school.id),
    onSuccess: ({ orgSlug, token }) => {
      if (owner?.email) {
        toast.add({
          title: t("resent", { email: owner.email }),
          type: "success",
          timeout: 4000,
        })
      } else if (token) {
        setLink(
          urlOnHost(
            window.location.origin,
            `${orgSlug}.${appConfig.rootDomain}`,
            `/activate?token=${encodeURIComponent(token)}`
          )
        )
      }
    },
    onError: (error) =>
      toast.add({
        title: ta(apiErrorMessage(error)),
        type: "error",
        timeout: 6000,
      }),
  })

  return (
    <Section
      title={t("title")}
      actions={
        <>
          {canResend && (
            <Button
              variant="outline"
              disabled={resend.isPending}
              onClick={() => resend.mutate()}
            >
              {owner.email ? t("resend") : t("newLink")}
            </Button>
          )}
          {manages && (
            <Button variant="outline" onClick={() => setTransferring(true)}>
              {owner ? t("transfer") : t("choose")}
            </Button>
          )}
        </>
      }
    >
      {owner ? (
        <div className="flex flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {owner.name}
            {owner.status !== "active" && (
              <Badge variant="outline">{t(`statuses.${owner.status}`)}</Badge>
            )}
          </p>
          {[owner.email, owner.phone].filter(Boolean).map((contact) => (
            <p key={contact} className="break-all text-muted-foreground">
              {contact}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">{t("none")}</p>
      )}
      {manages && (
        <TransferSheet
          open={transferring}
          onOpenChange={setTransferring}
          school={school}
        />
      )}
      <Dialog
        open={link !== null}
        onOpenChange={(open) => {
          if (!open) setLink(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("linkTitle")}</DialogTitle>
            <DialogDescription>
              {t("linkHint", { name: owner?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg border p-3 font-mono text-xs break-all select-all">
            {link}
          </p>
          <DialogFooter>
            <Button onClick={() => setLink(null)}>{t("close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  )
}

const EMPTY: TransferForm = { newOwnerUserId: "", demoteOldOwnerTo: "admin" }

/** Hands the school to another of its members. */
function TransferSheet({ open, onOpenChange, school }: SchoolSheetProps) {
  const t = useTranslations("admin.schools.transferSheet")
  const [text, setText] = useState("")
  const [chosen, setChosen] = useState<OrganizationMemberDto | null>(null)
  const changeOpen = (next: boolean) => {
    setText("")
    setChosen(null)
    onOpenChange(next)
  }
  const saved = useSchoolSaved(changeOpen)
  const q = useDebouncedValue(text.trim(), 250)
  const members = useOrganizationFindMembers(
    school.id,
    { limit: 20, ...(q && { q }) },
    { query: { enabled: open, placeholderData: keepPreviousData } }
  )

  const sheet = useMutationForm({
    schema: transferSchema,
    defaultValues: EMPTY,
    submit: (form) => organizationTransferOwnership(school.id, form),
    onSuccess: () => saved(t("saved", { name: chosen?.name ?? "" })),
  })
  const { discard } = sheet
  useEffect(() => {
    if (open) discard(EMPTY)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { control } = sheet.form
  return (
    <FormSheet
      open={open}
      onOpenChange={changeOpen}
      title={t("title")}
      description={t("description")}
      form={sheet}
      submitLabel={t("save")}
    >
      <Controller
        control={control}
        name="newOwnerUserId"
        render={({ field }) => (
          <EntityPicker<OrganizationMemberDto>
            label={t("newOwner")}
            placeholder={t("searchPlaceholder")}
            emptyText={t("noMatch")}
            search="server"
            onSearchChange={setText}
            isLoading={members.isFetching}
            items={(members.data?.items ?? []).filter((m) => !m.isOwner)}
            value={chosen}
            onValueChange={(member) => {
              setChosen(member)
              field.onChange(member?.userId ?? "")
            }}
            getId={(m) => m.userId}
            getLabel={(m) => m.name}
            getDescription={(m) => m.email ?? m.phone}
            error={sheet.errorOf("newOwnerUserId")}
          />
        )}
      />
      <p className="text-sm text-muted-foreground">{t("membersOnly")}</p>
      {school.owner && (
        <FormField
          id="old-owner"
          label={t("oldOwner", { name: school.owner.name })}
        >
          <FormSelect
            id="old-owner"
            className="w-full"
            control={control}
            name="demoteOldOwnerTo"
          >
            {OLD_OWNER.map((fate) => (
              <NativeSelectOption key={fate} value={fate}>
                {t(`fates.${fate}`)}
              </NativeSelectOption>
            ))}
          </FormSelect>
        </FormField>
      )}
    </FormSheet>
  )
}
