import { AuditLog } from '../entities/audit-log.entity';
import { PlatformAuditLog } from '../entities/platform-audit-log.entity';

/** A row of the school's audit log with the names of what it mentions. */
export class AuditLogEntryDto extends AuditLog {
  /** Null for the system, and for sign-in attempts by nobody we know. */
  actorName: string | null;
  /** What was acted on, when it still has a name to show. */
  entityName: string | null;
  /** Names for the ids found in the row (`before`, `after`), by id. */
  names: Record<string, string>;
}

/** A row of the platform log with the names of what it mentions. */
export class PlatformAuditLogEntryDto extends PlatformAuditLog {
  /** Null for the system, and for sign-in attempts by nobody we know. */
  actorName: string | null;
  /** What was acted on, when it still has a name to show. */
  entityName: string | null;
  /** The school concerned; null when there is none or it was deleted. */
  orgName: string | null;
  /** Names for the ids found in the row (`before`, `after`), by id. */
  names: Record<string, string>;
}
