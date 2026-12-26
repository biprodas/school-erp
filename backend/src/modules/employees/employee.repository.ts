import { Inject, Injectable } from '@nestjs/common';
import { Brackets, FindOptionsRelations, FindOptionsWhere } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { Employee } from './entities/employee.entity';
import {
  DEFAULT_PAGE_SIZE,
  PaginationQueryDto,
} from '~/common/dto/pagination-query.dto';
import { Paginated } from '~/common/dto/paginated.dto';
import { normalizePhone } from '~/common/identity/identifier';
import { containsPattern } from '~/shared/database/like';

const RELATIONS: FindOptionsRelations<Employee> = {
  department: true,
  // The default role is what an invite gives.
  designation: { defaultRole: true },
  user: true,
};

/** `q` on staff: name (English or Bangla, partial), number or phone. */
function matchesSearch(q: string) {
  const phone = normalizePhone(q);
  return new Brackets((or) => {
    or.where(`lower(e.first_name || ' ' || e.last_name) LIKE :like`, {
      like: containsPattern(q),
    })
      .orWhere(`coalesce(e.name_bn, '') LIKE :likeBn`, {
        likeBn: containsPattern(q),
      })
      .orWhere('lower(e.employee_number) = lower(:number)', { number: q });
    // Staff phones are stored as typed (`01712…`, `+880 1712…`): compare
    // the last ten digits, the number without its country code.
    if (phone) {
      or.orWhere(
        `right(regexp_replace(coalesce(e.phone, ''), '[^0-9]', '', 'g'), 10) = :phoneTail`,
        { phoneTail: phone.replace(/\D/g, '').slice(-10) },
      );
    }
  });
}

/** Writable columns (relations and the virtual name excluded). */
export type EmployeePatch = Partial<
  Omit<
    Employee,
    | 'department'
    | 'designation'
    | 'user'
    | 'photoFile'
    | 'fullName'
    | 'syncFullName'
  >
>;

@Injectable()
export class EmployeeRepository extends BaseTenantRepository<Employee> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Employee, 'Employee');
  }

  findByIdWithRelations(id: string): Promise<Employee | null> {
    return this.repo.findOne({ where: { id }, relations: RELATIONS });
  }

  findByEmployeeNumber(employeeNumber: string): Promise<Employee | null> {
    return this.repo.findOne({ where: { employeeNumber } });
  }

  findByUserId(userId: string): Promise<Employee | null> {
    return this.repo.findOne({ where: { userId } });
  }

  /** The NID alone (the column isn't loaded with the record). */
  async findNid(id: string): Promise<string | null> {
    const row = await this.repo.findOne({
      where: { id },
      select: { id: true, nid: true },
    });
    return row?.nid ?? null;
  }

  /** Whether they are a class or subject teacher now (not ended). */
  hasCurrentAssignments(id: string): Promise<boolean> {
    return this.repo
      .createQueryBuilder('e')
      .where('e.id = :id', { id })
      .andWhere('e.orgId = :orgId', { orgId: this.orgId })
      .andWhere(
        `(EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.employee_id = e.id AND ct.effective_to IS NULL)
          OR EXISTS (SELECT 1 FROM subject_teachers st WHERE st.employee_id = e.id AND st.effective_to IS NULL))`,
      )
      .getExists();
  }

  /** Writes columns only (loaded relations would win over changed ids). */
  async updateFields(id: string, patch: EmployeePatch): Promise<void> {
    if (Object.values(patch).every((v) => v === undefined)) return;
    await this.repo.update({ id }, patch);
  }

  /** One page of staff; `q` searches name, number and phone. */
  async findFiltered(
    where: FindOptionsWhere<Employee>,
    page: PaginationQueryDto,
    q?: string,
  ): Promise<Paginated<Employee>> {
    const text = q?.trim();
    if (!text) {
      return this.findPage(
        { where, relations: RELATIONS, order: { createdAt: 'DESC' } },
        page,
      );
    }
    const { page: number = 1, limit = DEFAULT_PAGE_SIZE } = page;
    const qb = this.repo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.department', 'department')
      .leftJoinAndSelect('e.designation', 'designation')
      .leftJoinAndSelect('designation.defaultRole', 'defaultRole')
      .leftJoinAndSelect('e.user', 'user')
      .where('e.org_id = :orgId', { orgId: this.orgId })
      .andWhere(matchesSearch(text));
    if (Object.keys(where).length) qb.andWhere(where);
    const [items, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .addOrderBy('e.id', 'ASC')
      .skip((number - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return new Paginated(items, total, { page: number, limit });
  }
}
