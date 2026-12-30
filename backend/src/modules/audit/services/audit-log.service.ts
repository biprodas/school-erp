import { Injectable } from '@nestjs/common';
import { Paginated } from '~/common/dto/paginated.dto';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { AuditLogEntryDto } from '../dto/audit-log-entry.dto';
import { FilterAuditLogDto } from '../dto/filter-audit-log.dto';
import { AuditLogRepository } from '../repositories/audit-log.repository';
import { AuditNameRepository } from '../repositories/audit-name.repository';
import { idsIn, knownUsersIn, withNames } from './audit-names';

/**
 * Reads the school's audit log. Apart from `AuditService`, which every
 * feature (settings included) writes through, so reading can use them.
 */
@Injectable()
export class AuditLogService {
  constructor(
    private readonly auditRepo: AuditLogRepository,
    private readonly names: AuditNameRepository,
    private readonly settings: SettingsService,
  ) {}

  /** The log with names in place of the ids each row holds. */
  async findFiltered(
    filter: FilterAuditLogDto,
  ): Promise<Paginated<AuditLogEntryDto>> {
    const { timeZone } = await this.settings.getSection('locale');
    const { items, meta } = await this.auditRepo.findFiltered(filter, timeZone);
    const found = await this.names.namesOf(
      [...new Set(items.flatMap(idsIn))],
      knownUsersIn(items),
    );
    return new Paginated(
      items.map((row) => withNames(row, found)),
      meta.total,
      meta,
    );
  }
}
