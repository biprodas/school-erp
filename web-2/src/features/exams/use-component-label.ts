import { useTranslations } from "next-intl"

import { COMPONENTS } from "~/features/academics/schemas"

/** A component's name; one the catalog doesn't know shows its code. */
export function useComponentLabel() {
  const t = useTranslations("academics.curriculum.components")
  return (code: string) => {
    const known = COMPONENTS.find((c) => c === code)
    return known ? t(known) : code.toUpperCase()
  }
}
