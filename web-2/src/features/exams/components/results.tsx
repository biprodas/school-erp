"use client"

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"

import { NoAccess } from "~/components/no-access"
import { allows } from "~/features/access/permissions"
import { usePermissions } from "~/features/access/use-permissions"

import { VIEWS } from "../results"
import { ResultDetail } from "./result-detail"
import { ResultList } from "./result-list"

/**
 * `/app/exams/results` (PRD 6.9 tabulation, workflow 7.4 steps 4 and 5):
 * a session's results by class with where each stands, then one of them:
 * working it out, publishing, and its sheets. Both are in the URL.
 */
export function Results() {
  const permissions = usePermissions()
  const [{ session, result, view }, setWhere] = useQueryStates({
    session: parseAsString,
    result: parseAsString,
    // Asked for by the reports page before a result is chosen.
    view: parseAsStringLiteral(VIEWS),
  })
  if (!allows(permissions, { permission: "results:read" })) return <NoAccess />
  return result ? (
    <ResultDetail
      key={result}
      id={result}
      onDeleted={() => void setWhere({ result: null })}
    />
  ) : (
    <ResultList
      session={session}
      view={view}
      onSession={(id) => void setWhere({ session: id })}
    />
  )
}
