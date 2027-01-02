import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import { User } from '~/modules/users/entities/user.entity';
import { personSearch } from '~/shared/database/person-search';
import { PlatformAuditLogEntryDto } from '../dto/audit-log-entry.dto';
import { FilterPlatformAuditLogDto } from '../dto/filter-audit-log.dto';
import { PlatformAuditLog } from '../entities/platform-audit-log.entity';
import { auditLogWhere } from './audit-log-filter';
import { idsIn, withNames } from './audit-names';

/** Names for the ids a platform row can hold; a membership is its user. */
const NAMES_SQL = `
  SELECT u.id, coalesce(u.name, u.email, u.phone) AS name FROM users u
   WHERE u.id = ANY($1::uuid[])
  UNION ALL SELECT o.id, o.name FROM organizations o
   WHERE o.id = ANY($1::uuid[])
  UNION ALL SELECT p.id, p.name FROM plans p
   WHERE p.id = ANY($1::uuid[])
  UNION ALL SELECT m.id, coalesce(u.name, u.email, u.phone)
    FROM memberships m JOIN users u ON u.id = m.user_id
   WHERE m.id = ANY($1::uuid[])`;

/**
 * Reads the platform audit log on the root connection, with names. Apart
 * from `PlatformAuditService`, which every platform action writes through.
 */
@Injectable()
export class PlatformAuditLogService {
  constructor(
    @InjectRepository(PlatformAuditLog)
    private readonly repo: Repository<PlatformAuditLog>,
  ) {}

  /** Newest first, with names in place of the ids each row holds. */
  async findFiltered(
    filter: FilterPlatformAuditLogDto,
  ): Promise<Paginated<PlatformAuditLogEntryDto>> {
    const { page = 1, limit = DEFAULT_PAGE_SIZE, actor, orgId } = filter;
    const qb = this.repo
      .createQueryBuilder('log')
      .where(auditLogWhere<PlatformAuditLog>(filter));
    if (orgId) qb.andWhere('log.orgId = :orgId', { orgId });
    if (actor?.trim()) {
      const { sql, params } = personSearch('actor', actor);
      qb.innerJoin(User, 'actor', 'actor.id = log.actorUserId').andWhere(
        sql,
        params,
      );
    }
    // `seq` breaks ties between rows written at the same instant.
    const [rows, total] = await qb
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.seq', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getManyAndCount();

    const found = await this.namesOf(rows);
    const items = rows.map((row) => ({
      ...withNames(row, found),
      orgName: (row.orgId && found.get(row.orgId)) || null,
    }));
    return new Paginated(items, total, { page, limit });
  }

  private async namesOf(rows: PlatformAuditLog[]) {
    const ids = new Set(rows.flatMap(idsIn));
    for (const { orgId } of rows) if (orgId) ids.add(orgId);
    if (!ids.size) return new Map<string, string>();
    const names: { id: string; name: string }[] = await this.repo.query(
      NAMES_SQL,
      [[...ids]],
    );
    return new Map(names.map(({ id, name }) => [id, name]));
  }
}
