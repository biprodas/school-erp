import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import { Paginated } from '~/common/dto/paginated.dto';
import { User } from '~/modules/users/entities/user.entity';
import { addDays } from '~/shared/dates/local-date';
import { FilterAuditLogDto } from '../dto/filter-audit-log.dto';
import { auditLogWhere } from '../services/audit-log-filter';
import { AuditLog } from '../entities/audit-log.entity';

/**
 * Insert and read only: the app role has no UPDATE or DELETE on
 * `audit_logs`, so nothing here edits a row.
 */
@Injectable()
export class AuditLogRepository extends BaseTenantRepository<AuditLog> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, AuditLog, 'AuditLog');
  }

  /** Newest first; days are the school's own. */
  async findFiltered(
    filter: FilterAuditLogDto,
    timeZone: string,
  ): Promise<Paginated<AuditLog>> {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? DEFAULT_PAGE_SIZE;
    const { from, to, actor, ...shared } = filter;
    const qb = this.repo
      .createQueryBuilder('log')
      .where(auditLogWhere<AuditLog>(shared))
      .andWhere('log.orgId = :orgId', { orgId: this.orgId });
    if (from) {
      qb.andWhere(
        'log.createdAt >= CAST(:from AS timestamp) AT TIME ZONE :timeZone',
        { from, timeZone },
      );
    }
    if (to) {
      qb.andWhere(
        'log.createdAt < CAST(:until AS timestamp) AT TIME ZONE :timeZone',
        { until: addDays(to, 1), timeZone },
      );
    }
    const q = actor?.trim();
    if (q) {
      // Phones are stored as +8801…: match however the number was typed.
      const digits = /^[\d\s+-]+$/.test(q)
        ? q.replace(/\D/g, '').replace(/^(880|0)/, '')
        : '';
      qb.innerJoin(User, 'actor', 'actor.id = log.actorUserId').andWhere(
        `(actor.name ILIKE :q OR actor.email ILIKE :q${digits ? ' OR actor.phone LIKE :phone' : ''})`,
        {
          q: `%${q.replace(/[\\%_]/g, '\\$&')}%`,
          ...(digits && { phone: `%${digits}%` }),
        },
      );
    }
    // `seq` breaks ties between rows written at the same instant, so OFFSET
    // paging neither repeats nor skips rows.
    const [rows, total] = await qb
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.seq', 'DESC')
      .offset((page - 1) * limit)
      .limit(limit)
      .getManyAndCount();
    return new Paginated(rows, total, { page, limit });
  }
}
