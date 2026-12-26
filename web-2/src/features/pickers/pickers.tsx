"use client"

import { keepPreviousData } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { useAcademicYearFindAll } from "~/api/generated/tenant-academic-years"
import { useClassFindAll } from "~/api/generated/tenant-classes"
import {
  useEmployeeFindAll,
  useEmployeeFindOne,
} from "~/api/generated/tenant-employees"
import {
  useGuardianFindAll,
  useGuardianFindOne,
} from "~/api/generated/tenant-guardians"
import { useSectionFindAll } from "~/api/generated/tenant-sections"
import {
  useStudentFindAll,
  useStudentFindOne,
} from "~/api/generated/tenant-students"
import { useSubjectFindAll } from "~/api/generated/tenant-subjects"
import type {
  AcademicYear,
  Class,
  Employee,
  Guardian,
  Section,
  Student,
  Subject,
} from "~/api/generated/model"
import { EntityPicker } from "~/components/entity-picker"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { useDebouncedValue } from "~/hooks/use-debounced-value"

/** The backend's page limit: setup lists (sessions, classes) fit in one. */
const ALL = 100
/** Matches shown for a typed search. */
const MATCHES = 20

/** What every picker takes: the chosen record's id, as forms store it. */
export interface PickerProps {
  value: string | null
  onChange: (id: string | null) => void
  /** Defaults to the record type ("Session", "Student", …). */
  label?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  clearable?: boolean
  error?: string
  className?: string
}

const byId = <T extends { id: string }>(items: T[], id: string | null) =>
  (id && items.find((item) => item.id === id)) || null

const common = (props: PickerProps) => ({
  placeholder: props.placeholder,
  required: props.required,
  disabled: props.disabled,
  clearable: props.clearable,
  error: props.error,
  className: props.className,
  onValueChange: (item: { id: string } | null) =>
    props.onChange(item?.id ?? null),
  getId: (item: { id: string }) => item.id,
})

/** Debounced search text for the server-side pickers. */
function useSearchText() {
  const [text, setText] = useState("")
  const q = useDebouncedValue(text.trim(), 250)
  return { q: q || undefined, setText }
}

// Local lists: a school has a handful of each, so they load once and
// filter as people type.

export function SessionPicker(props: PickerProps) {
  const t = useTranslations("pickers")
  const f = useSchoolFormat()
  const query = useAcademicYearFindAll({ limit: ALL })
  const items = query.data?.items ?? []
  return (
    <EntityPicker<AcademicYear>
      {...common(props)}
      label={props.label ?? t("session")}
      value={byId(items, props.value)}
      items={items}
      getLabel={(s) => s.name}
      getDescription={(s) =>
        s.isCurrent
          ? t("currentSession")
          : s.startDate &&
            s.endDate &&
            t("dates", { from: f.date(s.startDate), to: f.date(s.endDate) })
      }
      isLoading={query.isPending}
      emptyText={query.isPending ? t("loading") : t("noSessions")}
    />
  )
}

export function ClassPicker(props: PickerProps) {
  const t = useTranslations("pickers")
  const query = useClassFindAll({ limit: ALL })
  const items = query.data?.items ?? []
  return (
    <EntityPicker<Class>
      {...common(props)}
      label={props.label ?? t("class")}
      value={byId(items, props.value)}
      items={items}
      getLabel={(c) => c.name}
      isLoading={query.isPending}
      emptyText={query.isPending ? t("loading") : t("noClasses")}
    />
  )
}

/**
 * Sections of one session (a section belongs to one), optionally of one
 * class. Without a class each shows as "Class 6 – A".
 */
export function SectionPicker({
  academicYearId,
  classId,
  ...props
}: PickerProps & { academicYearId: string | null; classId?: string | null }) {
  const t = useTranslations("pickers")
  const query = useSectionFindAll(
    {
      academicYearId: academicYearId ?? undefined,
      classId: classId ?? undefined,
      limit: ALL,
    },
    { query: { enabled: !!academicYearId } }
  )
  const items = academicYearId ? (query.data?.items ?? []) : []
  const label = (s: Section) =>
    classId || !s.schoolClass
      ? s.name
      : t("sectionOfClass", { className: s.schoolClass.name, section: s.name })
  return (
    <EntityPicker<Section>
      {...common(props)}
      label={props.label ?? t("section")}
      value={byId(items, props.value)}
      items={items}
      getLabel={label}
      disabled={props.disabled || !academicYearId}
      placeholder={academicYearId ? props.placeholder : t("chooseSessionFirst")}
      isLoading={!!academicYearId && query.isPending}
      emptyText={query.isPending ? t("loading") : t("noSections")}
    />
  )
}

export function SubjectPicker(props: PickerProps) {
  const t = useTranslations("pickers")
  const query = useSubjectFindAll({ limit: ALL })
  const items = query.data?.items ?? []
  return (
    <EntityPicker<Subject>
      {...common(props)}
      label={props.label ?? t("subject")}
      value={byId(items, props.value)}
      items={items}
      getLabel={(s) => s.name}
      getDescription={(s) => s.code}
      isLoading={query.isPending}
      emptyText={query.isPending ? t("loading") : t("noSubjects")}
    />
  )
}

// Server search: staff, students and guardians run into the thousands.
// The chosen record is fetched by id when it isn't among the matches.

export function EmployeePicker(props: PickerProps) {
  const t = useTranslations("pickers")
  const { q, setText } = useSearchText()
  const list = useEmployeeFindAll(
    { q, limit: MATCHES },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = list.data?.items ?? []
  const listed = byId(items, props.value)
  const one = useEmployeeFindOne(props.value ?? "", {
    query: { enabled: !!props.value && !listed },
  })
  return (
    <EntityPicker<Employee>
      {...common(props)}
      label={props.label ?? t("employee")}
      value={props.value ? (listed ?? one.data ?? null) : null}
      items={items}
      getLabel={(e) => e.fullName}
      getDescription={(e) =>
        [e.employeeNumber, e.designation?.title].filter(Boolean).join(" · ")
      }
      search="server"
      onSearchChange={setText}
      isLoading={list.isFetching}
      placeholder={props.placeholder ?? t("searchStaff")}
      emptyText={t("noMatches")}
      loadingText={t("searching")}
    />
  )
}

/** Students, optionally within a session, class or section. */
export function StudentPicker({
  academicYearId,
  classId,
  sectionId,
  ...props
}: PickerProps & {
  academicYearId?: string | null
  classId?: string | null
  sectionId?: string | null
}) {
  const t = useTranslations("pickers")
  const { q, setText } = useSearchText()
  const list = useStudentFindAll(
    {
      q,
      academicYearId: academicYearId ?? undefined,
      classId: classId ?? undefined,
      sectionId: sectionId ?? undefined,
      limit: MATCHES,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = list.data?.items ?? []
  const listed = byId(items, props.value)
  const one = useStudentFindOne(props.value ?? "", {
    query: { enabled: !!props.value && !listed },
  })
  return (
    <EntityPicker<Student>
      {...common(props)}
      label={props.label ?? t("student")}
      value={props.value ? (listed ?? one.data ?? null) : null}
      items={items}
      getLabel={(s) => s.fullName}
      getDescription={(s) => s.admissionNumber}
      search="server"
      onSearchChange={setText}
      isLoading={list.isFetching}
      placeholder={props.placeholder ?? t("searchStudents")}
      emptyText={t("noMatches")}
      loadingText={t("searching")}
    />
  )
}

export function GuardianPicker(props: PickerProps) {
  const t = useTranslations("pickers")
  const { q, setText } = useSearchText()
  const list = useGuardianFindAll(
    { q, limit: MATCHES },
    { query: { placeholderData: keepPreviousData } }
  )
  const items = list.data?.items ?? []
  const listed = byId(items, props.value)
  const one = useGuardianFindOne(props.value ?? "", {
    query: { enabled: !!props.value && !listed },
  })
  return (
    <EntityPicker<Guardian>
      {...common(props)}
      label={props.label ?? t("guardian")}
      value={props.value ? (listed ?? one.data ?? null) : null}
      items={items}
      getLabel={(g) => g.name}
      getDescription={(g) => g.phone}
      search="server"
      onSearchChange={setText}
      isLoading={list.isFetching}
      placeholder={props.placeholder ?? t("searchGuardians")}
      emptyText={t("noMatches")}
      loadingText={t("searching")}
    />
  )
}
