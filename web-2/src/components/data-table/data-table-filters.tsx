"use client"

import { SearchIcon } from "lucide-react"
import { useEffect, useId, useState } from "react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "~/components/ui/input-group"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { useDebouncedValue } from "~/hooks/use-debounced-value"

/**
 * A search box for a list's `q`-style filter. Typing updates the URL once
 * it pauses (300 ms), replacing the history entry so Back skips keystrokes.
 */
export function SearchFilter({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string | null
  onChange: (value: string | null) => void
  /** Accessible name (the field has no visible label). */
  label: string
  placeholder?: string
}) {
  const [text, setText] = useState(value ?? "")
  const debounced = useDebouncedValue(text, 300)

  // Follow the URL when it changes elsewhere (Back, "Clear filters").
  const [seen, setSeen] = useState(value)
  if (value !== seen) {
    setSeen(value)
    setText(value ?? "")
  }

  useEffect(() => {
    const next = debounced.trim() || null
    if (next !== (value || null)) onChange(next)
    // `value` is the URL's: only a new debounced text triggers a change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  return (
    <InputGroup className="w-full sm:w-64">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </InputGroup>
  )
}

/**
 * A select filter with an "all" choice that clears it. `options` carry
 * the translated labels.
 */
export function SelectFilter<T extends string>({
  value,
  onChange,
  label,
  allLabel,
  options,
}: {
  value: T | null
  onChange: (value: T | null) => void
  label: string
  allLabel: string
  options: { value: T; label: string }[]
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <NativeSelect
        id={id}
        className="w-full sm:w-44"
        value={value ?? ""}
        onChange={(e) => onChange((e.target.value || null) as T | null)}
      >
        <NativeSelectOption value="">{allLabel}</NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}
