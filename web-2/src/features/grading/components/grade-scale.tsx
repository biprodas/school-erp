"use client"

import { useTranslations } from "next-intl"

import type {
  GradeBandViewDto as GradeBand,
  GradingTemplateDtoKind as GradingKind,
} from "~/api/generated/model"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { cn } from "~/lib/utils"

/** Top grade first. */
export const byMarks = (bands: GradeBand[]) =>
  [...bands].sort((a, b) => b.minPercent - a.minPercent)

/** "GPA out of 5" or the kind of scale. */
export function KindLabel({
  kind,
  bands,
}: {
  kind: GradingKind
  bands: GradeBand[]
}) {
  const t = useTranslations("grading.scale")
  const f = useSchoolFormat()
  const top = Math.max(0, ...bands.map((b) => b.point))
  return (
    <span className="text-sm text-muted-foreground">
      {kind === "gpa"
        ? t("kinds.gpa", { scale: f.number(top) })
        : t(`kinds.${kind}`)}
    </span>
  )
}

/** A band's share of the 0–100 line (its marks, inclusive). */
const share = (band: GradeBand) =>
  Math.max(1, band.maxPercent - band.minPercent + 1)

/**
 * The grades' own blue (Tailwind's sky-700), apart from the green of the
 * buttons and steps around the ruler. The same in both themes.
 */
const GRADE_BLUE = "oklch(0.5 0.134 242.75)"

/** Lighter shades need black text in the light theme (4.5:1, WCAG AA). */
const WHITE_FROM = 0.87

/**
 * A grade's shade: the passing grades from pale to deep blue as they
 * rise, the failing ones in red.
 */
function shade(band: GradeBand, passing: GradeBand[]) {
  if (band.isFail) {
    return { style: undefined, className: "bg-destructive/8 text-destructive" }
  }
  // `passing` runs from the top grade down.
  const rank = passing.length - 1 - passing.indexOf(band)
  const strength =
    passing.length > 1 ? 0.22 + (0.78 * rank) / (passing.length - 1) : 1
  return {
    style: {
      backgroundColor: `color-mix(in oklab, ${GRADE_BLUE} ${Math.round(strength * 100)}%, transparent)`,
    },
    className:
      strength >= WHITE_FROM ? "text-white" : "text-black dark:text-white",
  }
}

/**
 * The grade scale as a marks ruler: bands sized by their marks, from 0 on
 * the left to 100 on the right, the boundaries numbered underneath and the
 * pass mark picked out. Phones get tiles (top grade first) instead, as the
 * bands would be too narrow to label. `compact` is the small ruler: grade
 * letters only, the marks for screen readers.
 */
export function GradeScale({
  label,
  kind,
  bands,
  compact = false,
}: {
  /** The list's accessible name. */
  label: string
  kind: GradingKind
  /** Top grade first. */
  bands: GradeBand[]
  compact?: boolean
}) {
  const t = useTranslations("grading.scale")
  const f = useSchoolFormat()
  const showPoints = kind !== "percentage"
  const passing = bands.filter((b) => !b.isFail)
  const total = bands.reduce((sum, b) => sum + share(b), 0)

  // Boundaries left to right, at each band's lowest mark, then 100.
  const ascending = [...bands].reverse()
  const ticks = ascending.map((band, i) => ({
    value: band.minPercent,
    left:
      (ascending.slice(0, i).reduce((sum, b) => sum + share(b), 0) / total) *
      100,
  }))
  const top = Math.max(...bands.map((b) => b.maxPercent))
  const passMark = passing.length
    ? Math.min(...passing.map((b) => b.minPercent))
    : null

  return (
    <div className="flex flex-col gap-1.5">
      <ul
        aria-label={label}
        className={cn(
          compact
            ? "flex h-6 flex-row-reverse overflow-hidden rounded"
            : "grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5 sm:flex sm:h-14 sm:flex-row-reverse sm:gap-0 sm:overflow-hidden sm:rounded-md"
        )}
      >
        {bands.map((band) => {
          const look = shade(band, passing)
          const range = t("range", {
            min: f.number(band.minPercent),
            max: f.number(band.maxPercent),
          })
          return (
            <li
              key={band.letter}
              // Exactly its share of the line, so the boundaries meet the
              // numbers under the ruler: no grow, no shrink, and separators
              // drawn as an inset shadow (a border would take up width).
              // The grid of tiles on phones ignores the flex basis.
              style={{
                ...look.style,
                flex: `0 0 ${(share(band) / total) * 100}%`,
              }}
              title={`${band.letter}: ${range}`}
              className={cn(
                "flex min-w-0 flex-col items-center justify-center text-center",
                look.className,
                compact
                  ? "text-[11px] font-semibold shadow-[inset_-1px_0_0_var(--card)] first:shadow-none"
                  : "gap-0.5 rounded-md px-2 py-1.5 sm:rounded-none sm:px-0.5 sm:py-0 sm:shadow-[inset_-1px_0_0_var(--card)] sm:first:shadow-none"
              )}
            >
              <span
                className={cn(
                  "truncate",
                  !compact && "text-sm font-semibold",
                  // Too thin to read on a phone: the title and the list
                  // still name it.
                  compact && share(band) / total < 0.07 && "max-sm:sr-only"
                )}
              >
                {band.letter}
              </span>
              <span
                className={cn(
                  "text-xs tabular-nums",
                  compact ? "sr-only" : "sm:sr-only"
                )}
              >
                {range}
              </span>
              {showPoints && (
                <span
                  className={cn(
                    "text-xs tabular-nums",
                    compact && "sr-only",
                    !compact && "sm:text-[10px]"
                  )}
                >
                  {t("point", { point: f.number(band.point) })}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {!compact && (
        <div aria-hidden className="relative h-9 max-sm:hidden">
          {[...ticks, { value: top, left: 100 }].map(
            ({ value, left }, i, all) => {
              const isPass = value === passMark
              return (
                <span
                  key={`${value}-${i}`}
                  style={{ left: `${left}%` }}
                  className={cn(
                    "absolute top-0 flex flex-col text-[11px] tabular-nums",
                    i === 0
                      ? "items-start"
                      : i === all.length - 1
                        ? "-translate-x-full items-end"
                        : "-translate-x-1/2 items-center",
                    isPass
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-px",
                      isPass ? "h-2.5 bg-foreground" : "bg-border"
                    )}
                  />
                  {f.number(value)}
                  {isPass && (
                    <span className="font-normal whitespace-nowrap text-muted-foreground">
                      {t("passMark")}
                    </span>
                  )}
                </span>
              )
            }
          )}
        </div>
      )}
    </div>
  )
}
