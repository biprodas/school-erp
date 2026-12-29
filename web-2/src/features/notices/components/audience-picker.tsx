"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { SearchIcon, XIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"

import type {
  NoticeAudienceOptionsDto,
  NoticeOptionDto,
} from "~/api/generated/model"
import { useNoticePeople } from "~/api/generated/tenant-notices"
import { Checkbox } from "~/components/ui/checkbox"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "~/components/ui/input-group"
import { useRoleLabel } from "~/features/shell/role-label"
import { useDebouncedValue } from "~/hooks/use-debounced-value"

import type { AudienceType } from "../schemas"

interface PickerProps {
  value: string[]
  onChange: (ids: string[]) => void
  /** What the notice names already, for ids the choices don't list. */
  current: NoticeOptionDto[]
  error?: string
}

/** The classes, sections, groups, roles or people a notice is for. */
export function AudiencePicker({
  type,
  options,
  ...props
}: PickerProps & {
  type: AudienceType
  options: NoticeAudienceOptionsDto
}) {
  const roleLabel = useRoleLabel()
  switch (type) {
    case "class":
      return <Checks type={type} choices={options.classes} {...props} />
    case "group":
      return <Checks type={type} choices={options.groups} {...props} />
    case "role":
      return (
        <Checks
          type={type}
          choices={options.roles.map(({ id, name }) => ({
            id,
            name: roleLabel(name),
          }))}
          {...props}
        />
      )
    case "section":
      return (
        <Checks
          type={type}
          choices={options.sections.map(({ id, name, className }) => ({
            id,
            name: `${className} ${name}`,
          }))}
          {...props}
        />
      )
    case "users":
      return <People {...props} />
    default:
      return null
  }
}

const toggled = (ids: string[], id: string, on: boolean) =>
  on ? [...ids, id] : ids.filter((other) => other !== id)

function Checks({
  type,
  choices,
  value,
  onChange,
  current,
  error,
}: PickerProps & {
  type: "class" | "group" | "role" | "section"
  choices: NoticeOptionDto[]
}) {
  const t = useTranslations("notices.pick")
  const id = useId()
  // An earlier session's section stays until it is taken off.
  const listed = new Set(choices.map((c) => c.id))
  const all = [...choices, ...current.filter((c) => !listed.has(c.id))]
  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="mb-2 text-sm font-medium">{t(type)}</legend>
      {all.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <div className="grid max-h-56 gap-x-4 overflow-y-auto rounded-lg border px-3 py-1 sm:grid-cols-2">
          {all.map((choice) => (
            <label
              key={choice.id}
              className="flex min-h-9 min-w-0 items-center gap-3 text-sm"
            >
              <Checkbox
                checked={value.includes(choice.id)}
                onCheckedChange={(on) =>
                  onChange(toggled(value, choice.id, on))
                }
              />
              <span className="min-w-0 break-words">{choice.name}</span>
            </label>
          ))}
        </div>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** People found by name, kept as a list that can be shortened again. */
function People({ value, onChange, current, error }: PickerProps) {
  const t = useTranslations("notices.pick")
  const roleLabel = useRoleLabel()
  const id = useId()
  const [names, setNames] = useState(
    () => new Map(current.map((c) => [c.id, c.name]))
  )
  const [text, setText] = useState("")
  const q = useDebouncedValue(text.trim(), 300)
  const searching = q.length >= 2
  const query = useNoticePeople(
    { q },
    { query: { enabled: searching, placeholderData: keepPreviousData } }
  )
  const found = searching ? (query.data ?? []) : []

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {t("users")}
      </label>
      {value.length > 0 && (
        <ul aria-label={t("chosen")} className="flex flex-wrap gap-2">
          {value.map((userId) => {
            const name = names.get(userId) ?? t("formerMember")
            return (
              <li key={userId}>
                <button
                  type="button"
                  onClick={() => onChange(toggled(value, userId, false))}
                  aria-label={t("remove", { name })}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-secondary px-3 text-sm text-secondary-foreground outline-none hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {name}
                  <XIcon aria-hidden className="size-3.5" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="search"
          autoComplete="off"
          placeholder={t("searchPeople")}
          value={text}
          onChange={(event) => setText(event.target.value)}
          // Enter would send the notice.
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault()
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      </InputGroup>
      {searching &&
        (found.length ? (
          <div
            role="group"
            aria-label={t("matches")}
            className="flex max-h-56 flex-col overflow-y-auto rounded-lg border px-3 py-1"
          >
            {found.map((person) => (
              <label
                key={person.userId}
                className="flex min-h-11 items-center gap-3 text-sm"
              >
                <Checkbox
                  checked={value.includes(person.userId)}
                  onCheckedChange={(on) => {
                    setNames((now) =>
                      new Map(now).set(person.userId, person.name)
                    )
                    onChange(toggled(value, person.userId, on))
                  }}
                />
                <span className="flex min-w-0 flex-col">
                  <span className="break-words">{person.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      ...person.roles.map(roleLabel),
                      person.phoneEnding &&
                        t("phoneEnding", { digits: person.phoneEnding }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            {query.isError
              ? t("searchFailed")
              : query.isFetching
                ? t("searching")
                : t("nobody")}
          </p>
        ))}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
