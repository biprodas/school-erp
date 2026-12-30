"use client"

import { useMutation } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useMemo, useState, type FormEvent } from "react"
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type UseFormReturn,
} from "react-hook-form"
import type { $ZodType } from "zod/v4/core"

import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage, serverFieldErrors } from "~/lib/forms/api-errors"
import type { FieldMessage } from "~/lib/forms/form-state"
import { zodResolver } from "~/lib/forms/zod-resolver"

/**
 * A form that saves through the API from the browser (create and edit
 * screens; the sign-in pages use `useActionForm` and server actions). The
 * schema (`zod/mini`, messages are `validation` keys) is checked first;
 * then `submit` runs as a mutation. A `VALIDATION_FAILED` answer puts each
 * error under its field; any other failure becomes `rootError`, by code,
 * unless `messages` has a sentence of the feature's own for it.
 */
export function useMutationForm<Input extends FieldValues, Output, Result>({
  schema,
  defaultValues,
  submit,
  onSuccess,
  messages,
  mode = "onTouched",
}: {
  schema: $ZodType<Output, Input>
  defaultValues: DefaultValues<Input>
  submit: (values: Output) => Promise<Result>
  /** After a save: refresh lists (`invalidateApi`), close, toast. */
  onSuccess?: (result: Result, values: Output) => void | Promise<void>
  /** Feature sentences for backend codes, e.g. `{ SECTION_HAS_STUDENTS }`. */
  messages?: Partial<Record<string, string>>
  mode?: "onTouched" | "onChange" | "onSubmit"
}) {
  // react-hook-form keeps errors in a mutable `formState`; the React
  // Compiler would memoize reads of it and show stale (missing) errors.
  "use no memo"
  const inner = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues,
    mode,
  })
  const form = useReconnecting(inner)
  const mutation = useMutation({ mutationFn: submit })
  const [rootError, setRootError] = useState<string | null>(null)
  const tv = useTranslations("validation")
  const ta = useTranslations("apiErrors")

  const save = form.handleSubmit(async (values) => {
    setRootError(null)
    let result: Result
    try {
      result = await mutation.mutateAsync(values)
    } catch (error) {
      for (const field of serverFieldErrors(error)) {
        form.setError(field.path as Path<Input>, {
          type: "server",
          message: field.message,
        })
      }
      const own = isApiError(error) ? messages?.[error.code] : undefined
      setRootError(own ?? ta(apiErrorMessage(error)))
      return
    }
    // What was saved is the new starting point: nothing is unsaved now.
    form.reset(form.getValues())
    await onSuccess?.(result, values)
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    void save(event)
  }

  /** The translated error of a field, if it has one. */
  function errorOf(name: Path<Input>): string | undefined {
    const message = form.getFieldState(name, form.formState).error?.message
    return message ? tv(message as FieldMessage) : undefined
  }

  /** Back to the starting values, with no errors (a sheet reopened). */
  function discard(values?: DefaultValues<Input>) {
    form.reset(values ?? defaultValues)
    setRootError(null)
  }

  return {
    form,
    onSubmit,
    errorOf,
    discard,
    rootError,
    pending: mutation.isPending,
    /** Something was changed and not saved (guards closing and leaving). */
    isDirty: form.formState.isDirty,
  }
}

/**
 * The form with a `register` that is new after every `reset`. A reset
 * forgets the registered inputs and counts on the next render to register
 * them again; the React Compiler skips that render's `register("x")` while
 * `register` is the same function, and what is typed is then lost.
 */
function useReconnecting<Input extends FieldValues, Output>(
  form: UseFormReturn<Input, unknown, Output>
): UseFormReturn<Input, unknown, Output> {
  const [resets, setResets] = useState(0)
  return useMemo(
    () => ({
      ...form,
      // Replaced on every render of `useForm`, so never copied.
      get formState() {
        return form.formState
      },
      register: (...args) => form.register(...args),
      reset: (...args) => {
        form.reset(...args)
        setResets((n) => n + 1)
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, resets]
  )
}

export type MutationForm<
  Input extends FieldValues = FieldValues,
  Output = unknown,
  Result = unknown,
> = ReturnType<typeof useMutationForm<Input, Output, Result>>
