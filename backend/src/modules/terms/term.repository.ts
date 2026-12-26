import { Inject, Injectable } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Term } from './entities/term.entity';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { Paginated } from '~/common/dto/paginated.dto';

@Injectable()
export class TermRepository extends BaseTenantRepository<Term> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Term, 'Term');
  }

  findByName(academicYearId: string, name: string): Promise<Term | null> {
    return this.repo.findOne({ where: { academicYearId, name } });
  }

  /** Another term of the session sharing a day with start..end. */
  findOverlapping(
    academicYearId: string,
    startDate: string,
    endDate: string,
    exceptId?: string,
  ): Promise<Term | null> {
    const qb = this.repo
      .createQueryBuilder('t')
      .where('t.orgId = :orgId', { orgId: this.orgId })
      .andWhere('t.academicYearId = :academicYearId', { academicYearId })
      .andWhere('t.startDate <= :endDate', { endDate })
      .andWhere('t.endDate >= :startDate', { startDate });
    if (exceptId) qb.andWhere('t.id <> :exceptId', { exceptId });
    return qb.getOne();
  }

  /** Whether an exam belongs to the term. */
  isUsedByExams(id: string): Promise<boolean> {
    return this.repo
      .createQueryBuilder('t')
      .where('t.id = :id', { id })
      .andWhere('t.orgId = :orgId', { orgId: this.orgId })
      .andWhere('EXISTS (SELECT 1 FROM exams e WHERE e.term_id = t.id)')
      .getExists();
  }

  findFiltered(
    where: FindOptionsWhere<Term>,
    page: PaginationQueryDto,
  ): Promise<Paginated<Term>> {
    return this.findPage(
      { where, order: { sortOrder: 'ASC', startDate: 'ASC' } },
      page,
    );
  }
}
