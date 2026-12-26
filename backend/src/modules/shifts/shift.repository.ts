import { Inject, Injectable } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Shift } from './entities/shift.entity';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { Paginated } from '~/common/dto/paginated.dto';

@Injectable()
export class ShiftRepository extends BaseTenantRepository<Shift> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Shift, 'Shift');
  }

  findByName(name: string): Promise<Shift | null> {
    return this.repo.findOne({ where: { name } });
  }

  /** Whether a fee structure is set for the shift. */
  hasFeeStructures(id: string): Promise<boolean> {
    return this.repo
      .createQueryBuilder('s')
      .where('s.id = :id', { id })
      .andWhere('s.orgId = :orgId', { orgId: this.orgId })
      .andWhere(
        'EXISTS (SELECT 1 FROM fee_structures fs WHERE fs.shift_id = s.id)',
      )
      .getExists();
  }

  findFiltered(
    where: FindOptionsWhere<Shift>,
    page: PaginationQueryDto,
  ): Promise<Paginated<Shift>> {
    return this.findPage(
      { where, order: { sortOrder: 'ASC', startTime: 'ASC' } },
      page,
    );
  }
}
