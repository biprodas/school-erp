import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { StudentGuardian } from '../entities/student-guardian.entity';

@Injectable()
export class StudentGuardianRepository extends BaseTenantRepository<StudentGuardian> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, StudentGuardian, 'StudentGuardian');
  }

  findByStudent(studentId: string): Promise<StudentGuardian[]> {
    return this.repo.find({
      where: { studentId },
      relations: { guardian: true },
      order: { createdAt: 'ASC' },
    });
  }

  /** One link with its guardian, 404 if missing. */
  async findWithGuardian(id: string): Promise<StudentGuardian> {
    const link = await this.repo.findOne({
      where: { id },
      relations: { guardian: true },
    });
    if (!link) {
      throw new NotFoundException(`StudentGuardian with id "${id}" not found`);
    }
    return link;
  }

  /** Links of many students, with their guardians. */
  findByStudents(studentIds: string[]): Promise<StudentGuardian[]> {
    if (!studentIds.length) return Promise.resolve([]);
    return this.repo.find({
      where: { studentId: In(studentIds) },
      relations: { guardian: true },
    });
  }

  /** A guardian's links, oldest first. */
  findByGuardian(guardianId: string): Promise<StudentGuardian[]> {
    return this.repo.find({
      where: { guardianId },
      order: { createdAt: 'ASC' },
    });
  }

  /** The students a guardian is linked to. */
  async studentIdsOf(guardianId: string): Promise<string[]> {
    const links = await this.repo.find({
      where: { guardianId },
      select: { id: true, studentId: true },
    });
    return links.map((l) => l.studentId);
  }

  findLink(
    studentId: string,
    guardianId: string,
  ): Promise<StudentGuardian | null> {
    return this.repo.findOne({ where: { studentId, guardianId } });
  }

  /** Removes every link of a guardian (when the guardian is deleted). */
  async deleteByGuardian(guardianId: string): Promise<void> {
    await this.repo.delete({ guardianId });
  }

  /** Clears the primary flag on every guardian link for a student. */
  async clearPrimary(studentId: string): Promise<void> {
    await this.repo.update(
      { studentId, isPrimary: true },
      { isPrimary: false },
    );
  }
}
