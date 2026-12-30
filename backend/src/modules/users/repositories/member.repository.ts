import { Inject, Injectable } from '@nestjs/common';
import { FindOptionsWhere, ILike, In } from 'typeorm';
import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Paginated } from '~/common/dto/paginated.dto';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import { type FilterOrgUserDto, MemberKind } from '../dto/filter-org-user.dto';
import { Membership } from '~/modules/memberships/entities/membership.entity';

type MemberQuery = FilterOrgUserDto;

export interface MemberFilters {
  userIds?: string[];
}

/** Memberships of the current organization, with the user account joined. */
@Injectable()
export class MemberRepository extends BaseTenantRepository<Membership> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Membership, 'Member');
  }

  count(): Promise<number> {
    return this.repo.count();
  }

  findByUserId(userId: string): Promise<Membership | null> {
    return this.repo.findOne({ where: { userId }, relations: { user: true } });
  }

  /** Active members whose name contains `text`, by name. */
  searchActive(text: string, limit: number): Promise<Membership[]> {
    const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
    return this.repo.find({
      where: {
        status: MembershipStatus.ACTIVE,
        user: { name: ILike(pattern) },
      },
      relations: { user: true },
      order: { user: { name: 'ASC' }, id: 'ASC' },
      take: limit,
    });
  }

  /** One page of members by name; `portalRoleIds` tell families apart. */
  async findMembers(
    {
      q,
      kind,
      status,
      roleId,
      page = 1,
      limit = DEFAULT_PAGE_SIZE,
    }: MemberQuery,
    portalRoleIds: string[],
  ): Promise<Paginated<Membership>> {
    const qb = this.repo
      .createQueryBuilder('m')
      .innerJoinAndSelect('m.user', 'u')
      .where('m.orgId = :orgId', { orgId: this.orgId });
    if (status) qb.andWhere('m.status = :status', { status });
    if (q?.trim()) {
      const like = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
      // Stored as +8801…: match however the number was typed.
      const digits = /^[\d\s+-]+$/.test(q)
        ? q.replace(/\D/g, '').replace(/^(880|0)/, '')
        : '';
      qb.andWhere(
        `(u.name ILIKE :q OR u.email ILIKE :q${digits ? ' OR u.phone LIKE :phone' : ''})`,
        { q: like(q.trim()), ...(digits && { phone: `%${digits}%` }) },
      );
    }
    const holds = (condition: string) =>
      `EXISTS (SELECT 1 FROM "user_roles" ur
        WHERE ur."org_id" = m."org_id" AND ur."user_id" = m."user_id"
          AND ${condition})`;
    if (roleId) qb.andWhere(holds('ur."role_id" = :roleId'), { roleId });
    if (kind) {
      const family = portalRoleIds.length
        ? `(m."is_admin" = false AND ${holds('ur."role_id" IN (:...portal)')}
            AND NOT ${holds('ur."role_id" NOT IN (:...portal)')})`
        : 'false';
      qb.andWhere(kind === MemberKind.FAMILY ? family : `NOT ${family}`, {
        portal: portalRoleIds,
      });
    }
    const [items, total] = await qb
      .orderBy('u.name', 'ASC')
      .addOrderBy('m.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return new Paginated(items, total, { page, limit });
  }

  findFiltered(filters: MemberFilters = {}): Promise<Membership[]> {
    const where: FindOptionsWhere<Membership> = {};
    if (filters.userIds) where.userId = In(filters.userIds);
    return this.repo.find({
      where,
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });
  }
}
