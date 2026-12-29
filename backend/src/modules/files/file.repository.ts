import { Inject, Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { StoredFile } from './entities/stored-file.entity';

@Injectable()
export class FileRepository extends BaseTenantRepository<StoredFile> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, StoredFile, 'StoredFile');
  }

  async findByIds(ids: string[]): Promise<StoredFile[]> {
    return ids.length ? this.repo.find({ where: { id: In(ids) } }) : [];
  }
}
