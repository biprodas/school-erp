import type { ReactNode } from "react"

/** A titled card on a school's page, with its actions. */
export function Section({
  title,
  actions,
  children,
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="flex-1">{children}</div>
      <div className="flex flex-wrap gap-2 empty:hidden">{actions}</div>
    </section>
  )
}
