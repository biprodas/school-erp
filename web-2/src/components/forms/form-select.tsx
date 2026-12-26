"use client"

import type { ComponentProps } from "react"
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form"

import { NativeSelect } from "~/components/ui/native-select"

/**
 * A `NativeSelect` bound to a form field as a controlled value. Use it
 * when the options load after the form (from the API): with `register`
 * the browser picks the first option while the list is empty, so the
 * select shows "None" although the form still holds the saved choice.
 */
export function FormSelect<F extends FieldValues>({
  control,
  name,
  children,
  ...props
}: {
  control: Control<F>
  name: Path<F>
} & Omit<
  ComponentProps<typeof NativeSelect>,
  "name" | "value" | "defaultValue" | "onChange" | "onBlur" | "ref"
>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <NativeSelect
          {...props}
          ref={field.ref}
          name={field.name}
          value={field.value ?? ""}
          onChange={(event) => field.onChange(event.target.value)}
          onBlur={field.onBlur}
        >
          {children}
        </NativeSelect>
      )}
    />
  )
}
