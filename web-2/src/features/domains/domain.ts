import { z } from "zod/mini"

import type { DomainDto } from "~/api/generated/model"
import type { FieldMessage } from "~/lib/forms/form-state"

/** A domain stops working after its records are missing this long. */
const GRACE_MS = 7 * 24 * 60 * 60 * 1000

/** `https://ERP.School.edu.bd/login` → `erp.school.edu.bd`. */
export const hostnameOf = (typed: string) =>
  typed
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/:?#].*$/, "")
    .replace(/\.$/, "")

const LABEL = "[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?"
const HOSTNAME = new RegExp(`^(${LABEL}\\.)+[a-z]([a-z0-9-]*[a-z0-9])$`)

const message = (key: FieldMessage) => ({ error: key })

export const domainSchema = z.object({
  hostname: z.pipe(
    z.string().check(
      z.refine((v) => v.trim() !== "", {
        ...message("domainRequired"),
        abort: true,
      }),
      z.refine((v) => {
        const host = hostnameOf(v)
        return host.length <= 253 && HOSTNAME.test(host)
      }, message("domainInvalid"))
    ),
    z.transform(hostnameOf)
  ),
})

/** What a domain's state means to the school. */
export type DomainState = "waiting" | "working" | "failing" | "stopped"

export function domainState(
  domain: Pick<DomainDto, "status" | "dnsFailingSince">
): DomainState {
  if (domain.status === "pending") return "waiting"
  if (domain.status === "inactive") return "stopped"
  return domain.dnsFailingSince ? "failing" : "working"
}

/** When a failing domain stops working. */
export const stopsAt = (failingSince: string) =>
  new Date(new Date(failingSince).getTime() + GRACE_MS).toISOString()
