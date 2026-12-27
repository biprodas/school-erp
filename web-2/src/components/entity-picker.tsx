"use client"

import { useTranslations } from "next-intl"
import { useId, type ReactNode } from "react"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "~/components/ui/combobox"
import { cn } from "~/lib/utils"

export interface EntityPickerProps<T> {
  /** Visible label above the field. */
  label: string
  /** The chosen record, or null. */
  value: T | null
  onValueChange: (value: T | null) => void
  /** The choices: the whole list (`search="local"`) or the server's matches. */
  items: T[]
  getId: (item: T) => string
  /** What the field shows once chosen, and what local search matches. */
  getLabel: (item: T) => string
  /** A second, quieter line under the label (ID, phone, class). */
  getDescription?: (item: T) => ReactNode
  /**
   * `local` filters `items` as people type; `server` reports the text
   * through `onSearchChange` and shows `items` as they come.
   */
  search?: "local" | "server"
  onSearchChange?: (text: string) => void
  isLoading?: boolean
  placeholder?: string
  /** Shown when nothing matches (or while loading, `loadingText`). */
  emptyText: string
  loadingText?: string
  disabled?: boolean
  /** Adds a button that clears the choice. */
  clearable?: boolean
  required?: boolean
  /** Field error, shown under it and announced. */
  error?: string
  className?: string
}

/**
 * A searchable single choice of a record (doc/frontend-feature-plan.md F0).
 * The domain pickers (`features/pickers`) feed it from the API; this part
 * only knows how to show and choose.
 */
export function EntityPicker<T>({
  label,
  value,
  onValueChange,
  items,
  getId,
  getLabel,
  getDescription,
  search = "local",
  onSearchChange,
  isLoading,
  placeholder,
  emptyText,
  loadingText,
  disabled,
  clearable,
  required,
  error,
  className,
}: EntityPickerProps<T>) {
  const t = useTranslations("ui")
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Combobox
        items={items}
        value={value}
        onValueChange={(next) => onValueChange((next as T | null) ?? null)}
        itemToStringLabel={(item) => getLabel(item as T)}
        isItemEqualToValue={(a, b) => getId(a as T) === getId(b as T)}
        filter={search === "server" ? null : undefined}
        onInputValueChange={
          search === "server"
            ? (text, { reason }) => {
                if (reason !== "item-press") onSearchChange?.(text)
              }
            : undefined
        }
        disabled={disabled}
        required={required}
      >
        <ComboboxInput
          id={id}
          className="w-full"
          placeholder={placeholder}
          showClear={clearable && value !== null}
          triggerLabel={t("showOptions", { label })}
          clearLabel={t("clearChoice", { label })}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <ComboboxContent aria-busy={isLoading || undefined}>
          <ComboboxEmpty>
            {isLoading ? (loadingText ?? emptyText) : emptyText}
          </ComboboxEmpty>
          <ComboboxList>
            {(item: T) => (
              <ComboboxItem key={getId(item)} value={item}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{getLabel(item)}</span>
                  {getDescription && (
                    <span className="truncate text-xs text-muted-foreground">
                      {getDescription(item)}
                    </span>
                  )}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {error && (
        <p id={errorId} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
