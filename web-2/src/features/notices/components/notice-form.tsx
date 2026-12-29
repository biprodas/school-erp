"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { PaperclipIcon, UsersIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { Controller, useWatch } from "react-hook-form"

import type { ManagedNoticeDto } from "~/api/generated/model"
import {
  noticeCountReach,
  noticeCreate,
  noticeUpdate,
  noticeUpload,
  useNoticeAudiences,
} from "~/api/generated/tenant-notices"
import { FileDrop } from "~/components/file-drop"
import { ariaFor, FormField } from "~/components/forms/form-field"
import { FormSheet } from "~/components/forms/form-sheet"
import { useMutationForm } from "~/components/forms/use-mutation-form"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useSchoolToday } from "~/features/settings/use-school-today"
import { isApiError } from "~/lib/api/errors"
import { invalidateApi } from "~/lib/api/invalidate"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { fromLocalInput, toLocalInput } from "~/lib/format"

import {
  AUDIENCE_TYPES,
  expiryOf,
  lastDayOf,
  MAX_ATTACHMENTS,
  needsIds,
  noticeSchema,
  type AudienceType,
  type NoticeForm,
} from "../schemas"
import { AudiencePicker } from "./audience-picker"

/**
 * Writes a notice or changes one. It says how many people it reaches
 * before it goes out, since publishing notifies them. A published notice
 * keeps its publish time, and changing it notifies nobody again.
 */
export function NoticeFormSheet({
  open,
  onOpenChange,
  notice,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The notice to change; null writes a new one. */
  notice: ManagedNoticeDto | null
}) {
  const t = useTranslations("notices")
  const ta = useTranslations("apiErrors")
  const f = useSchoolFormat()
  const today = useSchoolToday()
  const queryClient = useQueryClient()
  const options = useNoticeAudiences({ query: { enabled: open } })
  const schoolWide = options.data?.schoolWide ?? false
  const published = !!notice && notice.status !== "scheduled"
  const until = notice?.expiresAt ? lastDayOf(notice.expiresAt, f.timeZone) : ""

  const sheet = useMutationForm({
    schema: noticeSchema(f.timeZone),
    defaultValues: {
      title: notice?.title ?? "",
      body: notice?.body ?? "",
      // Everyone holds for managers only; teachers get their sections.
      type: notice?.audience.type ?? ("" as AudienceType),
      ids: notice?.audience.ids ?? [],
      when: notice && !published ? "later" : "now",
      publishAt:
        notice && !published ? toLocalInput(notice.publishAt, f.timeZone) : "",
      until,
      pinned: notice?.pinned ?? false,
      isPublic: notice?.isPublic ?? false,
      attachments:
        notice?.attachments.map(({ fileId, name }) => ({ fileId, name })) ?? [],
    } satisfies NoticeForm as NoticeForm,
    submit: (form) => {
      const publishAt =
        form.when === "later"
          ? fromLocalInput(form.publishAt, f.timeZone)
          : null
      const body = {
        title: form.title,
        body: form.body,
        audience: {
          type: form.type,
          ...(needsIds(form.type) && { ids: form.ids }),
        },
        pinned: form.pinned,
        ...(schoolWide && { isPublic: form.isPublic }),
        attachmentFileIds: form.attachments.map((file) => file.fileId),
      }
      const expiresAt = form.until ? expiryOf(form.until, f.timeZone) : null
      if (!notice) {
        return noticeCreate({
          ...body,
          ...(publishAt && { publishAt }),
          ...(expiresAt && { expiresAt }),
        })
      }
      return noticeUpdate(notice.id, {
        ...body,
        // Unchanged, it keeps the exact time it had.
        ...(form.until !== until && { expiresAt }),
        ...(!published && { publishAt: publishAt ?? new Date().toISOString() }),
      })
    },
    messages: {
      NOTICE_EXPIRES_TOO_EARLY: t("expiresTooEarly"),
      NOTICE_PUBLISHED: t("alreadyPublished"),
      AUDIENCE_OUT_OF_SCOPE: t("outOfScope"),
      INVALID_ATTACHMENT: t("badAttachment"),
    },
    onSuccess: async (saved) => {
      onOpenChange(false)
      toast.add({
        title:
          saved.status === "scheduled"
            ? t("scheduledFor", { date: f.dateTime(saved.publishAt) })
            : published
              ? t("saved")
              : t("sent"),
        type: "success",
        timeout: 5000,
      })
      await invalidateApi(queryClient, "/api/notices")
    },
  })
  const { register, control, setValue, getValues } = sheet.form
  const [chosenType, ids, when, attachments] = useWatch({
    control,
    name: ["type", "ids", "when", "attachments"],
  })
  const types = AUDIENCE_TYPES.filter((v) => schoolWide || v === "section")
  const type: AudienceType | "" = chosenType

  const upload = useMutation({
    mutationFn: (file: File) => noticeUpload({ file }),
    onSuccess: ({ fileId }, file) =>
      setValue(
        "attachments",
        [...getValues("attachments"), { fileId, name: file.name }],
        { shouldDirty: true }
      ),
  })
  const uploadError = !upload.error
    ? null
    : isApiError(upload.error) && upload.error.code === "FILE_TYPE_NOT_ALLOWED"
      ? t("fileType")
      : ta(apiErrorMessage(upload.error))

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={notice ? t("editTitle") : t("new")}
      description={published ? t("editPublished") : t("newDescription")}
      form={{ ...sheet, pending: sheet.pending || upload.isPending }}
      submitLabel={
        published ? t("save") : when === "later" ? t("schedule") : t("publish")
      }
    >
      <FormField
        id="notice-title"
        label={t("noticeTitle")}
        error={sheet.errorOf("title")}
      >
        <Input
          id="notice-title"
          autoComplete="off"
          maxLength={200}
          {...register("title")}
          {...ariaFor("notice-title", sheet.errorOf("title"))}
        />
      </FormField>
      <FormField
        id="notice-body"
        label={t("body")}
        error={sheet.errorOf("body")}
      >
        <Textarea
          id="notice-body"
          rows={6}
          maxLength={20_000}
          {...register("body")}
          {...ariaFor("notice-body", sheet.errorOf("body"))}
        />
      </FormField>

      {options.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {ta(apiErrorMessage(options.error))}
        </p>
      ) : !options.data ? (
        <Skeleton className="h-16" />
      ) : (
        <>
          <FormField
            id="notice-audience"
            label={t("audience")}
            error={sheet.errorOf("type")}
          >
            <NativeSelect
              id="notice-audience"
              {...register("type", {
                onChange: () => {
                  setValue("ids", [], { shouldDirty: true })
                  sheet.form.clearErrors("ids")
                },
              })}
              {...ariaFor("notice-audience", sheet.errorOf("type"))}
            >
              <NativeSelectOption value="" disabled>
                {t("chooseAudience")}
              </NativeSelectOption>
              {types.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {t(`audiences.${value}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
          {type && (
            <AudiencePicker
              key={type}
              type={type}
              options={options.data}
              value={ids}
              onChange={(next) =>
                setValue("ids", next, {
                  shouldDirty: true,
                  shouldValidate: sheet.form.formState.isSubmitted,
                })
              }
              current={
                notice?.audience.type === type ? notice.audienceTargets : []
              }
              error={sheet.errorOf("ids")}
            />
          )}
          <Reach type={type} ids={ids} />
        </>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t("attachments")}</h3>
        {attachments.length > 0 && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {attachments.map((file) => (
              <li key={file.fileId} className="flex items-center gap-2 pl-3">
                <PaperclipIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1 text-sm break-words">
                  {file.name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("removeFile", { name: file.name })}
                  onClick={() =>
                    setValue(
                      "attachments",
                      attachments.filter((a) => a.fileId !== file.fileId),
                      { shouldDirty: true }
                    )
                  }
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {attachments.length < MAX_ATTACHMENTS && (
          <FileDrop
            purpose="attachment"
            label={t("addFile")}
            onFile={(file) => upload.mutate(file)}
            uploading={upload.isPending}
            error={uploadError}
          />
        )}
      </div>

      {!published && (
        <>
          <Controller
            control={control}
            name="when"
            render={({ field }) => (
              <RadioGroup
                aria-label={t("when")}
                value={field.value}
                onValueChange={field.onChange}
                className="flex flex-wrap gap-4"
              >
                {(["now", "later"] as const).map((value) => (
                  <Label
                    key={value}
                    className="flex min-h-9 items-center gap-2 text-sm font-normal"
                  >
                    <RadioGroupItem value={value} />
                    {t(value === "now" ? "publishNow" : "publishLater")}
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
          {when === "later" && (
            <FormField
              id="notice-publish-at"
              label={t("publishAt")}
              error={sheet.errorOf("publishAt")}
            >
              <Input
                id="notice-publish-at"
                type="datetime-local"
                min={`${today}T00:00`}
                {...register("publishAt")}
                {...ariaFor("notice-publish-at", sheet.errorOf("publishAt"))}
              />
            </FormField>
          )}
        </>
      )}
      <FormField
        id="notice-until"
        label={t("untilOptional")}
        error={sheet.errorOf("until")}
      >
        <Input
          id="notice-until"
          type="date"
          min={today}
          {...register("until")}
          {...ariaFor("notice-until", sheet.errorOf("until"))}
        />
      </FormField>
      <Toggle control={control} name="pinned" label={t("pin")} />
      {schoolWide && (
        <Toggle control={control} name="isPublic" label={t("showOnHomePage")} />
      )}
    </FormSheet>
  )
}

function Toggle({
  control,
  name,
  label,
}: {
  control: ReturnType<
    typeof useMutationForm<NoticeForm, NoticeForm, ManagedNoticeDto>
  >["form"]["control"]
  name: "pinned" | "isPublic"
  label: string
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex min-h-9 items-center gap-3 text-sm">
          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
          {label}
        </label>
      )}
    />
  )
}

/** How many people the chosen audience has, before anything is sent. */
function Reach({ type, ids }: { type: AudienceType | ""; ids: string[] }) {
  const t = useTranslations("notices")
  const ready = type !== "" && (!needsIds(type) || ids.length > 0)
  const query = useQuery({
    queryKey: ["/api/notices/reach", type, ids],
    queryFn: () =>
      noticeCountReach({
        type: type as AudienceType,
        ...(needsIds(type as AudienceType) && { ids }),
      }),
    enabled: ready,
    staleTime: 60_000,
  })
  const people = ready ? query.data?.people : undefined
  return (
    <p
      role="status"
      className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground"
    >
      {people !== undefined && (
        <>
          <UsersIcon aria-hidden className="size-4 shrink-0" />
          {people === 0
            ? t("reachesNobody")
            : t("willReach", { count: people })}
        </>
      )}
    </p>
  )
}
