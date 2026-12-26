import { Inject, Injectable } from '@nestjs/common';
import { FindOptionsWhere } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Designation } from './entities/designation.entity';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { Paginated } from '~/common/dto/paginated.dto';

@Injectable()
export class DesignationRepository extends BaseTenantRepository<Designation> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Designation, 'Designation');
  }

  findByTitle(title: string): Promise<Designation | null> {
    return this.repo.findOne({ where: { title } });
  }

  findFiltered(
    where: FindOptionsWhere<Designation>,
    page: PaginationQueryDto,
  ): Promise<Paginated<Designation>> {
    // The default role is shown in the list.
    return this.findPage(
      { where, relations: { defaultRole: true }, order: { createdAt: 'DESC' } },
      page,
    );
  }
}
