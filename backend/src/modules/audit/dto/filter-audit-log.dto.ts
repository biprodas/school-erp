import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';

/** What both audit logs filter by. */
export class AuditLogFilterBase extends PaginationQueryDto {
  /**
   * An action (`auth.account_locked`), or a prefix ending in `.` (`auth.`);
   * several are separated by commas.
   */
  @IsOptional()
  @MaxLength(1000)
  @Matches(/^[a-z_]+\.([a-z_]+)?(,[a-z_]+\.([a-z_]+)?)*$/)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  entityId?: string;

  @IsOptional()
  @IsUUID()
  actorUserId?: string;

  /** Part of the name, email or phone of who acted. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  actor?: string;
}

export class FilterAuditLogDto extends AuditLogFilterBase {
  /** First and last day, in the school's time zone. */
  @IsOptional()
  @IsDateOnly()
  from?: string;

  @IsOptional()
  @IsDateOnly()
  to?: string;
}

/** Platform log filters: the school concerned, plus the common ones. */
export class FilterPlatformAuditLogDto extends AuditLogFilterBase {
  @IsOptional()
  @IsUUID()
  orgId?: string;

  /**
   * Inclusive lower bound, an instant in ISO 8601
   * (`2026-10-01T06:00:00+06:00`). A date alone means midnight UTC.
   * Impossible dates (`2026-02-30`) are rejected.
   */
  @IsOptional()
  @IsISO8601({ strict: true })
  from?: string;

  /**
   * Exclusive upper bound, an instant in ISO 8601. A date alone means
   * midnight UTC at the start of that day, so `to=2026-10-02` ends with
   * October 1st (UTC).
   */
  @IsOptional()
  @IsISO8601({ strict: true })
  to?: string;
}
