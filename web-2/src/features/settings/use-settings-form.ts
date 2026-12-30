"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useEffect } from "react"
import type { DefaultValues, FieldValues } from "react-hook-form"
import type { $ZodType } from "zod/v4/core"

import { useMutationForm } from "~/components/forms/use-mutation-form"
import { toast } from "~/components/ui/toast"

import { settingsKeys } from "./api"

/** Reloads the settings, and the name, colours and dates every page shows. */
export function useRefreshSettings() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: settingsKeys.all }),
      queryClient.invalidateQueries({ queryKey: settingsKeys.display }),
    ])
}

/** A settings page's form: starts from `saved`, and says when it is saved. */
export function useSettingsForm<Input extends FieldValues, Output>({
  schema,
  saved,
  submit,
}: {
  schema: $ZodType<Output, Input>
  saved: Input
  submit: (values: Output) => Promise<unknown>
}) {
  const t = useTranslations("settings")
  const refresh = useRefreshSettings()
  const form = useMutationForm({
    schema,
    defaultValues: saved as DefaultValues<Input>,
    submit,
    onSuccess: async () => {
      await refresh()
      toast.add({ title: t("saved"), type: "success", timeout: 4000 })
    },
  })
  const { discard, isDirty } = form
  // Someone else's change shows, unless this form has changes of its own.
  const key = JSON.stringify(saved)
  useEffect(() => {
    if (!isDirty) discard(saved as DefaultValues<Input>)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return form
}
