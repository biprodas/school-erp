import { Inject, Injectable } from '@nestjs/common';
import { Brackets, FindOptionsWhere, IsNull, Not } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Guardian } from '../entities/guardian.entity';
import {
  DEFAULT_PAGE_SIZE,
  PaginationQueryDto,
} from '~/common/dto/pagination-query.dto';
import type { FilterGuardianDto } from '../dto/filter-guardian.dto';
import { Paginated } from '~/common/dto/paginated.dto';
import { normalizePhone } from '~/common/identity/identifier';
import { containsPattern } from '~/shared/database/like';

/** `q` on guardians: name (English or Bangla, partial) or phone. */
function matchesSearch(q: string) {
  const phone = normalizePhone(q);
  return new Brackets((or) => {
    or.where('lower(g.name) LIKE :like', { like: containsPattern(q) }).orWhere(
      `coalesce(g.name_bn, '') LIKE :likeBn`,
      {
        likeBn: containsPattern(q),
      },
    );
    if (phone) or.orWhere('g.phone = :phone', { phone });
  });
}

@Injectable()
export class GuardianRepository extends BaseTenantRepository<Guardian> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Guardian, 'Guardian');
  }

  /** The NID alone (the column isn't loaded with the record). */
  async findNid(id: string): Promise<string | null> {
    const row = await this.repo.findOne({
      where: { id },
      select: { id: true, nid: true },
    });
    return row?.nid ?? null;
  }

  findByIdWithUser(id: string): Promise<Guardian | null> {
    return this.repo.findOne({ where: { id }, relations: { user: true } });
  }

  /**
   * Guardians of students enrolled in the sections (scoped teachers).
   * Reads the link and enrollment tables by name, read-only.
   */
  async findInSections(
    filter: FilterGuardianDto,
    sectionIds: string[],
  ): Promise<Paginated<Guardian>> {
    const { page = 1, limit = DEFAULT_PAGE_SIZE } = filter;
    if (!sectionIds.length)
      return new Paginated<Guardian>([], 0, { page, limit });
    const qb = this.repo
      .createQueryBuilder('g')
      .where('g.org_id = :orgId', { orgId: this.orgId })
      .andWhere(
        `EXISTS (SELECT 1 FROM "student_guardians" sg
          JOIN "student_enrollments" e ON e.student_id = sg.student_id
          WHERE sg.guardian_id = g.id AND sg.org_id = :orgId
            AND e.org_id = :orgId AND e.section_id IN (:...sectionIds))`,
        { sectionIds },
      );
    if (filter.id) qb.andWhere('g.id = :id', { id: filter.id });
    if (filter.name) qb.andWhere('g.name = :name', { name: filter.name });
    const q = filter.q?.trim();
    if (q) qb.andWhere(matchesSearch(q));
    const [items, total] = await qb
      .orderBy('g.created_at', 'DESC')
      .addOrderBy('g.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return new Paginated(items, total, { page, limit });
  }

  findByPhone(phone: string): Promise<Guardian | null> {
    return this.repo.findOne({ where: { phone } });
  }

  /** Writes columns only. */
  async updateFields(
    id: string,
    patch: Partial<Omit<Guardian, 'user' | 'links'>>,
  ): Promise<void> {
    if (Object.values(patch).every((v) => v === undefined)) return;
    await this.repo.update({ id }, patch);
  }

  async userIds(): Promise<string[]> {
    const rows = await this.repo.find({
      where: { userId: Not(IsNull()) },
      select: { id: true, userId: true },
    });
    return rows.map((r) => r.userId!);
  }

  findByUserId(userId: string): Promise<Guardian | null> {
    return this.repo.findOne({ where: { userId } });
  }

  /** One page of guardians; `q` searches name and phone. */
  async findFiltered(
    where: FindOptionsWhere<Guardian>,
    page: PaginationQueryDto,
    q?: string,
  ): Promise<Paginated<Guardian>> {
    const text = q?.trim();
    if (!text) {
      return this.findPage(
        { where, relations: { user: true }, order: { createdAt: 'DESC' } },
        page,
      );
    }
    const { page: number = 1, limit = DEFAULT_PAGE_SIZE } = page;
    const qb = this.repo
      .createQueryBuilder('g')
      .leftJoinAndSelect('g.user', 'user')
      .where('g.org_id = :orgId', { orgId: this.orgId })
      .andWhere(matchesSearch(text));
    if (Object.keys(where).length) qb.andWhere(where);
    const [items, total] = await qb
      .orderBy('g.created_at', 'DESC')
      .addOrderBy('g.id', 'ASC')
      .skip((number - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return new Paginated(items, total, { page: number, limit });
  }
}
