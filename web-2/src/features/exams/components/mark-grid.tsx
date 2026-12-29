"use client"

import {
  createColumnHelper,
  FlexRender,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import {
  AlertCircleIcon,
  CheckIcon,
  LockIcon,
  MoreHorizontalIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import {
  memo,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react"

import type {
  MarkGridComponentDto,
  MarkGridStudentDto,
  MarkGridViewDto,
} from "~/api/generated/model"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu"
import { Input } from "~/components/ui/input"
import { Spinner } from "~/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { apiErrorMessage } from "~/lib/forms/api-errors"
import { cn } from "~/lib/utils"

import {
  ABSENT,
  cellKey,
  cellText,
  EXEMPT,
  parseCell,
  pastedBlock,
} from "../mark-cells"
import { useComponentLabel } from "../use-component-label"
import { useMarkEntry, type SaveState } from "../use-mark-entry"
import { SheetActions } from "./sheet-actions"

const features = tableFeatures({})
const col = createColumnHelper<typeof features, MarkGridStudentDto>()

/**
 * A mark sheet's entry grid (PRD 6.9): a row per student, a cell per
 * component, and the grade as marks come in. Arrows and Enter move
 * between cells, Tab goes along the row, Escape puts the saved mark back,
 * `AB` and `EX` mark absent and exempt, and a block copied from a
 * spreadsheet pastes from the cell. Everything saves by itself.
 */
export function MarkGrid({ grid }: { grid: MarkGridViewDto }) {
  const t = useTranslations("exams.marks")
  const f = useSchoolFormat()
  const label = useComponentLabel()
  const entry = useMarkEntry(grid)
  // Taken out so the handlers below depend on it alone, not on `entry`,
  // which is new on every key.
  const { type } = entry
  const body = useRef<HTMLTableSectionElement>(null)
  const { components } = grid.subject
  const { students } = grid
  const open = grid.canEnter && grid.sheet.status === "draft"
  // Students who left count neither as missing nor as done.
  const sitting = students.filter((s) => s.sits)
  const done = sitting.filter((s) => s.complete).length
  const [missing, setMissing] = useState(false)

  // The table gives the rows and columns; what a cell shows is decided
  // below, from plain values the React Compiler can follow.
  const columns = col.columns([
    col.display({ id: "student", header: () => t("student") }),
    ...components.map((component) =>
      col.display({
        id: component.id,
        header: () => (
          <span className="flex flex-col">
            <span>{label(component.component)}</span>
            <span className="text-xs font-normal text-muted-foreground">
              {component.passMarks === null
                ? t("outOf", { full: f.number(component.fullMarks) })
                : t("outOfPass", {
                    full: f.number(component.fullMarks),
                    pass: f.number(component.passMarks),
                  })}
            </span>
          </span>
        ),
      })
    ),
    col.display({ id: "total", header: () => t("total") }),
    col.display({ id: "grade", header: () => t("grade") }),
  ])
  const table = useTable({
    features,
    columns,
    data: students,
    getRowId: (student) => student.enrollmentId,
  })
  const rows = table.getRowModel().rows

  const focusCell = (row: number, column: number) =>
    body.current
      ?.querySelector<HTMLInputElement>(`[data-cell="${row}:${column}"]`)
      ?.focus()

  /** The next cell that can be typed in, going up or down a column. */
  function moveRow(row: number, column: number, step: 1 | -1) {
    let r = row + step
    while (students[r] && !students[r].sits) r += step
    if (students[r]) return focusCell(r, column)
    // Past the end: the next component, from its other end.
    const c = column + step
    if (!components[c]) return
    const from = step === 1 ? 0 : students.length - 1
    let first = from
    while (students[first] && !students[first].sits) first += step
    focusCell(first, c)
  }

  function onKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    row: number,
    column: number
  ) {
    // Composing (Bangla input methods) uses these keys itself.
    if (event.nativeEvent.isComposing || event.altKey) return
    if (event.ctrlKey || event.metaKey) return
    const input = event.currentTarget
    const { selectionStart: start, selectionEnd: end, value } = input
    const all = start === 0 && end === value.length
    const go = (move: () => void) => {
      event.preventDefault()
      move()
    }
    switch (event.key) {
      case "Enter":
        return go(() => moveRow(row, column, event.shiftKey ? -1 : 1))
      case "ArrowDown":
        return go(() => moveRow(row, column, 1))
      case "ArrowUp":
        return go(() => moveRow(row, column, -1))
      case "ArrowLeft":
        if (event.shiftKey || !(all || (start === 0 && end === 0))) return
        return go(() => focusCell(row, column - 1))
      case "ArrowRight":
        if (event.shiftKey || !(all || start === value.length)) return
        return go(() => focusCell(row, column + 1))
      case "Escape": {
        const student = students[row]
        const component = components[column]
        return go(() =>
          type([
            {
              enrollmentId: student.enrollmentId,
              componentId: component.id,
              text: cellText(student.marks[component.id]),
            },
          ])
        )
      }
    }
  }

  function onPaste(
    event: ClipboardEvent<HTMLInputElement>,
    row: number,
    column: number
  ) {
    const block = pastedBlock(event.clipboardData.getData("text"))
    if (!block) return
    event.preventDefault()
    type(
      block.flatMap((line, r) =>
        line.flatMap((text, c) => {
          const student = students[row + r]
          const component = components[column + c]
          // Empty cells of the block leave what is there.
          if (!student?.sits || !component || !text) return []
          return {
            enrollmentId: student.enrollmentId,
            componentId: component.id,
            text,
          }
        })
      )
    )
  }

  /** Before submitting: goes to the first cell still empty, if any. */
  function checkComplete() {
    const row = students.findIndex((s) => s.sits && !s.complete)
    setMissing(row !== -1)
    if (row === -1) return true
    focusCell(
      row,
      components.findIndex((c) => !cellText(students[row].marks[c.id]))
    )
    return false
  }
  const actions = (
    <SheetActions
      grid={grid}
      saving={entry.state !== "saved"}
      onSubmit={checkComplete}
    />
  )

  // Still submitted: results wait for every sheet of the class.
  if (students.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("noStudents")}
        </p>
        {actions}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {open ? (
        <>
          <p className="max-w-prose text-sm text-muted-foreground">
            {t("hint", { absent: ABSENT, exempt: EXEMPT })}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              {t("progress", {
                done: f.number(done),
                total: f.number(sitting.length),
              })}
            </p>
            <SaveStatus
              state={entry.state}
              invalid={entry.invalid}
              onRetry={entry.retry}
            />
          </div>
        </>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <LockIcon aria-hidden className="size-4 shrink-0" />
          {grid.canEnter ? t("locked") : t("notYours")}
        </p>
      )}
      {entry.state === "refused" && (
        <Refused error={entry.error} onReload={entry.reload} />
      )}

      {missing && open && done < sitting.length && (
        <p role="alert" className="text-sm text-destructive">
          {t("workflow.missing", { count: sitting.length - done })}
        </p>
      )}
      {actions}

      <div className="rounded-lg border">
        <Table>
          <TableCaption className="sr-only">
            {t("caption", {
              subject: grid.sheet.subjectName,
              className: grid.sheet.className,
              section: grid.sheet.sectionName,
            })}
          </TableCaption>
          <TableHeader>
            <TableRow>
              {table.getHeaderGroups()[0].headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={cn(
                    "h-auto py-2",
                    header.id === "student" &&
                      "sticky left-0 z-10 bg-background"
                  )}
                >
                  <FlexRender header={header} />
                </TableHead>
              ))}
              {open && (
                <TableHead>
                  <span className="sr-only">{t("actions")}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody ref={body}>
            {rows.map(({ id, original: student }, row) => {
              return (
                <MarkRow
                  key={id}
                  row={row}
                  student={student}
                  components={components}
                  open={open}
                  typed={components.map(
                    (c) => entry.drafts[cellKey(id, c.id)]?.text
                  )}
                  onType={type}
                  onLeave={entry.leave}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                />
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

interface MarkRowProps {
  row: number
  student: MarkGridStudentDto
  components: MarkGridComponentDto[]
  /** The sheet takes marks from this user. */
  open: boolean
  /** Per component, the text typed over the saved mark. */
  typed: (string | undefined)[]
  onType: ReturnType<typeof useMarkEntry>["type"]
  onLeave: ReturnType<typeof useMarkEntry>["leave"]
  onKeyDown: (
    event: KeyboardEvent<HTMLInputElement>,
    row: number,
    column: number
  ) => void
  onPaste: (
    event: ClipboardEvent<HTMLInputElement>,
    row: number,
    column: number
  ) => void
}

/**
 * One student. Memoized, so a key press draws one row and not the whole
 * class (300 cells for 60 students and five parts); `typed` is a new array
 * each time and is compared by its texts.
 */
const MarkRow = memo(
  function MarkRow({
    row,
    student,
    components,
    open,
    typed,
    onType,
    onLeave,
    onKeyDown,
    onPaste,
  }: MarkRowProps) {
    const t = useTranslations("exams.marks")
    const f = useSchoolFormat()
    const label = useComponentLabel()
    const id = student.enrollmentId
    return (
      <TableRow>
        <StudentCell student={student} />
        {components.map((component, column) => {
          const saved = cellText(student.marks[component.id])
          const text = typed[column]
          return (
            <TableCell key={component.id} className="align-top">
              {open && student.sits ? (
                <MarkCell
                  position={`${row}:${column}`}
                  label={t("cell", {
                    name: student.name,
                    part: label(component.component),
                  })}
                  fullMarks={component.fullMarks}
                  text={text ?? saved}
                  // The grade is of the saved mark, not of what is typed.
                  failed={
                    text === undefined &&
                    student.computed.failedComponents.includes(
                      component.component
                    )
                  }
                  onType={(next) =>
                    onType([
                      {
                        enrollmentId: id,
                        componentId: component.id,
                        text: next,
                      },
                    ])
                  }
                  onLeave={() => onLeave(id, component.id)}
                  onKeyDown={(event) => onKeyDown(event, row, column)}
                  onPaste={(event) => onPaste(event, row, column)}
                />
              ) : (
                <span className="tabular-nums">
                  {saved === ABSENT || saved === EXEMPT
                    ? saved
                    : saved
                      ? f.number(Number(saved))
                      : "–"}
                </span>
              )}
            </TableCell>
          )
        })}
        <Grade student={student} beside={open && student.sits} />
        {open && (
          <TableCell className="align-top">
            {student.sits && (
              <RowMenu
                student={student}
                components={components}
                label={label}
                onSet={(ids, text) =>
                  onType(
                    ids.map((componentId) => ({
                      enrollmentId: id,
                      componentId,
                      text,
                    }))
                  )
                }
              />
            )}
          </TableCell>
        )}
      </TableRow>
    )
  },
  (a, b) =>
    a.row === b.row &&
    a.student === b.student &&
    a.components === b.components &&
    a.open === b.open &&
    a.onType === b.onType &&
    a.onLeave === b.onLeave &&
    a.onKeyDown === b.onKeyDown &&
    a.onPaste === b.onPaste &&
    a.typed.length === b.typed.length &&
    a.typed.every((text, i) => text === b.typed[i])
)

function StudentCell({ student }: { student: MarkGridStudentDto }) {
  const t = useTranslations("exams.marks")
  return (
    <th
      scope="row"
      className="sticky left-0 z-10 max-w-36 min-w-36 bg-background p-2 text-left align-top font-normal sm:max-w-60 sm:min-w-52"
    >
      <span className="flex flex-col">
        <span className="font-medium break-words">{student.name}</span>
        <span className="text-xs text-muted-foreground">
          {student.rollNo
            ? t("roll", { roll: student.rollNo })
            : student.admissionNumber}
        </span>
        <span className="flex flex-wrap gap-1">
          {student.isFourth && <Badge variant="secondary">{t("fourth")}</Badge>}
          {!student.sits && (
            <Badge variant="outline">
              {student.active ? t("dropped") : t("left")}
            </Badge>
          )}
        </span>
      </span>
    </th>
  )
}

/** The total so far, and the grade once every part is in. */
function Grade({
  student,
  beside,
}: {
  student: MarkGridStudentDto
  /** Beside inputs: lined up with the text in them. */
  beside: boolean
}) {
  const t = useTranslations("exams.marks")
  const f = useSchoolFormat()
  const { computed, complete } = student
  const started = Object.values(student.marks).some(
    (c) => c.value !== null || c.absent || c.exempt
  )
  return (
    <>
      <TableCell className={cn("align-top tabular-nums", beside && "py-4")}>
        {started && !computed.exempt ? f.number(computed.marks) : "–"}
      </TableCell>
      <TableCell className={cn("align-top", beside && "py-4")}>
        {!complete ? (
          "–"
        ) : computed.exempt ? (
          t("exempt")
        ) : (
          <span
            className={cn(
              "font-medium",
              !computed.passed && "text-destructive"
            )}
          >
            {computed.letter}
            {!computed.passed && (
              <span className="sr-only"> {t("failed")}</span>
            )}
          </span>
        )}
      </TableCell>
    </>
  )
}

function MarkCell({
  position,
  label,
  fullMarks,
  text,
  failed,
  onType,
  onLeave,
  onKeyDown,
  onPaste,
}: {
  /** `row:column`, how the grid finds the cell to move to. */
  position: string
  label: string
  fullMarks: number
  text: string
  /** Below the part's own pass mark. */
  failed: boolean
  onType: (text: string) => void
  onLeave: () => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void
}) {
  const t = useTranslations("exams.marks")
  const f = useSchoolFormat()
  const id = useId()
  const [focused, setFocused] = useState(false)
  const parsed = parseCell(text, fullMarks)
  // Half-typed words ("e" of "ex") aren't mistakes yet; too many marks are.
  const problem =
    !parsed.ok && (parsed.problem === "range" || !focused)
      ? parsed.problem
      : null
  return (
    <div className="flex w-20 flex-col gap-1">
      <Input
        data-cell={position}
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? id : undefined}
        // Digits on phones; absent and exempt are in the row's menu.
        inputMode="decimal"
        autoComplete="off"
        className={cn(
          "text-right tabular-nums",
          failed && !problem && "text-destructive"
        )}
        value={text}
        onChange={(event) => onType(event.target.value)}
        onFocus={(event) => {
          setFocused(true)
          event.target.select()
        }}
        onBlur={() => {
          setFocused(false)
          onLeave()
        }}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
      />
      {problem && (
        <span id={id} className="text-xs whitespace-normal text-destructive">
          {problem === "range"
            ? t("tooMany", { full: f.number(fullMarks) })
            : t("notAMark", { absent: ABSENT, exempt: EXEMPT })}
        </span>
      )}
    </div>
  )
}

/**
 * Absent, exempt and clear without typing (phones show a number pad). Out
 * of the tab order: with a keyboard the cells take AB and EX.
 */
function RowMenu({
  student,
  components,
  label,
  onSet,
}: {
  student: MarkGridStudentDto
  components: MarkGridComponentDto[]
  label: (code: string) => string
  onSet: (componentIds: string[], text: string) => void
}) {
  const t = useTranslations("exams.marks")
  const all = components.map((c) => c.id)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            tabIndex={-1}
            aria-label={t("actionsFor", { name: student.name })}
          />
        }
      >
        <MoreHorizontalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={() => onSet(all, ABSENT)}>
          {t("setAbsent")}
        </DropdownMenuItem>
        {components.length > 1 &&
          components.map((c) => (
            <DropdownMenuItem key={c.id} onClick={() => onSet([c.id], ABSENT)}>
              {t("setAbsentIn", { part: label(c.component) })}
            </DropdownMenuItem>
          ))}
        <DropdownMenuItem onClick={() => onSet(all, EXEMPT)}>
          {t("setExempt")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onSet(all, "")}>
          {t("clear")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SaveStatus({
  state,
  invalid,
  onRetry,
}: {
  state: SaveState
  invalid: number
  onRetry: () => void
}) {
  const t = useTranslations("exams.marks")
  return (
    <div className="flex min-h-8 items-center gap-2 text-sm">
      <span role="status" className="flex items-center gap-1.5">
        {state === "saving" && <Spinner aria-hidden />}
        {state === "saved" && <CheckIcon aria-hidden className="size-4" />}
        {(state === "failed" || state === "invalid") && (
          <AlertCircleIcon
            aria-hidden
            className="size-4 shrink-0 text-destructive"
          />
        )}
        {state === "invalid"
          ? t("save.invalid", { count: invalid })
          : t(`save.${state}`)}
      </span>
      {state === "failed" && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t("save.retry")}
        </Button>
      )}
    </div>
  )
}

function Refused({
  error,
  onReload,
}: {
  error: unknown
  onReload: () => void
}) {
  const t = useTranslations("exams.marks")
  const ta = useTranslations("apiErrors")
  const code = isApiError(error) ? error.code : null
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-lg border border-destructive/40 p-3 text-sm"
    >
      <p>
        {code === "MARK_SHEET_LOCKED"
          ? t("refused.locked")
          : code === "NOT_IN_ROSTER"
            ? t("refused.roster")
            : ta(apiErrorMessage(error))}
      </p>
      <Button size="sm" variant="outline" onClick={onReload}>
        {t("refused.reload")}
      </Button>
    </div>
  )
}
